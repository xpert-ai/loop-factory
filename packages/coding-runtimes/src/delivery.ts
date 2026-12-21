// Recollect files from the original sandbox only. A failed export never changes the CLI outcome.
import { Inject, Injectable } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { basename } from 'node:path'
import { z } from 'zod/v3'
import { AgentSandboxProcessCapability, ArtifactsRuntimeCapability, ArtifactContentRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN, agentOutputDeliverySchema, AGENT_TASK_REPORT_MAX_BYTES,
  type RuntimeCapabilityRegistry, type AgentRuntimeContext, type AgentRuntimeHandle,
  type AgentRuntimeDeliveryRecovery, type AgentInvocationResult, type ArtifactVersionRecord,
  type ArtifactRecord, type AgentOutputDelivery } from '@xpert-ai/plugin-sdk'
import { receiptFor } from './handoff.js'

type Context = Pick<AgentRuntimeContext, 'invocationId' | 'scope' | 'capabilities' | 'signal'>
type Output = Pick<AgentInvocationResult, 'text' | 'report' | 'export' | 'artifacts'>
const MAX_FILE = 4 * 1024 * 1024, MAX_TOTAL = 24 * 1024 * 1024
const VERSION_KEY = 'delivery-v1'
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
class DeliveryError extends Error { constructor(readonly code: string) { super(code) } }

const digest = z.string().regex(/^[0-9a-f]{64}$/)
const fingerprint = z.object({ path: z.string().min(1), sha256: digest, bytes: z.number().int().nonnegative() })
export type DeliveryFingerprint = z.infer<typeof fingerprint>
type FileSnapshot = DeliveryFingerprint & { buffer: Buffer }
const handoff = z.object({
  invocationId: z.string().optional(), executionDirectory: z.string().optional(),
  artifacts: fingerprint.array().max(128).optional(), deliveryFiles: fingerprint.array().max(30).optional()
})

function samePaths(left?: readonly string[], right?: readonly string[]) {
  if (!left || !right) return left === right
  const paths = new Set(left)
  return paths.size === new Set(right).size && right.every(path => paths.has(path))
}

// The host authorizes recovery. Keep the original provider receipt as an independent
// constraint, including the distinction between fixed paths and a deferred selection.
function checkSelection(handle: AgentRuntimeHandle, delivery: AgentOutputDelivery, paths?: string[]) {
  if (handle.metadata?.delivery !== undefined) {
    const pinned = agentOutputDeliverySchema.parse(handle.metadata.delivery)
    if (pinned.mode !== delivery.mode || pinned.reportPath !== delivery.reportPath ||
      (pinned.mode !== 'none' && delivery.mode !== 'none' && !samePaths(pinned.paths, delivery.paths)))
      throw new DeliveryError('delivery_request_mismatch')
  }
  if (paths && (delivery.mode === 'none' || (delivery.paths && !samePaths(delivery.paths, paths))))
    throw new DeliveryError('delivery_request_mismatch')
}

function sourceValidator(request: AgentRuntimeDeliveryRecovery, receipt: ReturnType<typeof receiptFor>) {
  const data = handoff.safeParse(request.result.data ?? {})
  if (!data.success || (data.data.invocationId !== undefined && data.data.invocationId !== receipt.invocationId) ||
    (data.data.executionDirectory !== undefined && data.data.executionDirectory !== receipt.executionDirectory))
    return () => { throw new DeliveryError('delivery_receipt_invalid') }
  const expected = [...(data.data.artifacts ?? []), ...(data.data.deliveryFiles ?? [])]
  const report = request.result.report
  return (file: DeliveryFingerprint) => {
    if (expected.some(prior => prior.path === file.path && (prior.sha256 !== file.sha256 || prior.bytes !== file.bytes)) ||
      (report?.status === 'completed' && file.path === request.delivery.reportPath &&
        (report.sha256 !== file.sha256 || (report.path !== undefined && report.path !== file.path))))
      throw new DeliveryError('delivery_source_changed')
  }
}

function verifyVersion(version: ArtifactVersionRecord, artifactId: string, file: FileSnapshot, batch: string) {
  if (!version.id || version.artifactId !== artifactId || version.status !== 'active' || version.idempotencyKey !== VERSION_KEY)
    throw new DeliveryError('delivery_version_unavailable')
  // Versions predating batch digests still carry the original per-file proof.
  const previous = version.metadata?.loopfactoryBatchSha256
  if (version.sha256 !== file.sha256 || version.size !== file.bytes || (previous !== undefined && previous !== batch))
    throw new DeliveryError('delivery_source_changed')
}

function verifyOwner(artifact: ArtifactRecord, scope: Context['scope'], source: Pick<ArtifactRecord, 'pluginName' | 'resourceType' | 'resourceId'>) {
  if (!artifact.id || artifact.pluginName !== source.pluginName || artifact.resourceType !== source.resourceType ||
    artifact.resourceId !== source.resourceId || artifact.status !== 'active' ||
    artifact.tenantId !== scope.tenantId || artifact.userId !== scope.userId ||
    artifact.projectId !== scope.projectId || (artifact.organizationId ?? null) !== (scope.organizationId ?? null))
    throw new DeliveryError('delivery_artifact_unavailable')
}

@Injectable()
export class CodingOutputDelivery {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}

  async collect(handle: AgentRuntimeHandle, request: AgentRuntimeDeliveryRecovery, context: Context,
    observed?: DeliveryFingerprint[], inspectedReport?: FileSnapshot): Promise<Output> {
    const receipt = receiptFor(handle, context.invocationId)
    const delivery = agentOutputDeliverySchema.parse(request.delivery)
    checkSelection(handle, delivery, request.paths)
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const output: Output = { text: request.result.text, report: request.result.report,
      export: request.result.export, artifacts: request.result.artifacts }
    const checkSource = sourceValidator(request, receipt)
    const read = async (path: string, limit: number): Promise<FileSnapshot> => {
      context.signal?.throwIfAborted()
      try {
        // Initial collection reuses the exact handoff bytes. Recovery still reads and checks the original file.
        const file = inspectedReport?.path === path ? inspectedReport : await sandbox.readFile(receipt, path, limit)
        if (file.buffer.byteLength > limit) throw new DeliveryError('delivery_file_too_large')
        const buffer = Buffer.from(file.buffer)
        if (hash(buffer) !== file.sha256) throw new DeliveryError('delivery_digest_mismatch')
        const proof = { path, sha256: file.sha256, bytes: buffer.length }
        checkSource(proof)
        observed?.push(proof)
        return { ...proof, buffer }
      } catch (error) {
        if (error instanceof DeliveryError) throw error
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
          throw new DeliveryError(`delivery_file_missing:${path}`)
        throw new DeliveryError('delivery_file_unavailable')
      }
    }

    // Share one read between the report and the export, including any read failure.
    let reportRead: Promise<FileSnapshot> | undefined
    if (delivery.reportPath && output.report?.status !== 'completed') {
      reportRead = read(delivery.reportPath, AGENT_TASK_REPORT_MAX_BYTES)
      try {
        const file = await reportRead
        const text = file.buffer.toString('utf8')
        if (!file.buffer.equals(Buffer.from(text))) throw new DeliveryError('report_unavailable')
        output.text = text
        output.report = text.trim() ? { status: 'completed', path: delivery.reportPath, sha256: file.sha256 }
          : { status: 'failed', path: delivery.reportPath, code: 'report_empty' }
      } catch (error) {
        output.text = ''
        output.report = { status: 'failed', path: delivery.reportPath,
          code: error instanceof DeliveryError && error.code === 'delivery_file_too_large' ? 'report_too_large' : 'report_unavailable' }
      }
    }
    if (delivery.mode === 'none') return { ...output, export: { mode: 'none', status: 'not_requested' } }
    if (delivery.mode !== 'files') return { ...output, export: { mode: delivery.mode, status: 'unavailable', error: 'delivery_mode_unsupported' } }
    if (output.export?.status === 'completed') return output
    try {
      if (!context.scope.projectId) throw new DeliveryError('delivery_project_required')
      const selection = delivery.paths ?? request.paths
      if (!delivery.paths && request.paths && !agentOutputDeliverySchema.safeParse({ mode: 'files', paths: request.paths }).success)
        throw new DeliveryError('delivery_selection_invalid')
      const paths = [...new Set([...(selection ?? []), ...(delivery.reportPath ? [delivery.reportPath] : [])])]
      if (!paths.length) throw new DeliveryError('delivery_selection_required')
      if (paths.length > 30) throw new DeliveryError('delivery_file_count_limit')
      if (new Set(paths.map(path => basename(path))).size !== paths.length) throw new DeliveryError('delivery_duplicate_names')
      const files: FileSnapshot[] = []
      let size = 0, missing: DeliveryError | undefined
      for (const path of paths) {
        try {
          const file = path === delivery.reportPath && reportRead ? await reportRead : await read(path, MAX_FILE)
          size += file.bytes
          if (size > MAX_TOTAL) throw new DeliveryError('delivery_total_too_large')
          files.push(file)
        } catch (error) {
          // Pin the other available files even when the first selected file is missing.
          if (!(error instanceof DeliveryError) || !error.code.startsWith('delivery_file_missing:')) throw error
          missing ??= error
        }
      }
      if (missing) throw missing
      return { ...output, artifacts: await this.commit(files, context), export: { mode: 'files', status: 'completed' } }
    } catch (error) {
      return { ...output, export: { mode: 'files', status: 'failed',
        error: error instanceof DeliveryError ? error.code : 'artifact_commit_unavailable' } }
    }
  }

  private async commit(files: FileSnapshot[], context: Context) {
    const artifacts = this.capabilities.require(ArtifactsRuntimeCapability)
    const content = this.capabilities.require(ArtifactContentRuntimeCapability)
    // All writers start with the same file. Its immutable version binds even the files that
    // have not yet been written when a commit response is lost.
    const ordered = [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    const batch = hash(Buffer.from(JSON.stringify(ordered.map(f => [f.path, f.bytes, f.sha256]))))
    const entries = []
    const { tenantId, organizationId, projectId, userId } = context.scope
    for (const file of ordered) {
      context.signal?.throwIfAborted()
      const source = { pluginName: '@xpert-ai/plugin-loopfactory', resourceType: 'coding-output',
        resourceId: `${context.invocationId}:${hash(Buffer.from(file.path))}` }
      const artifact = await artifacts.findArtifactBySource({ ...source, includeDeleted: true })
      let prior: ArtifactVersionRecord | undefined
      if (artifact) {
        verifyOwner(artifact, context.scope, source)
        const versions = await artifacts.listArtifactVersions({ artifactId: artifact.id, idempotencyKey: VERSION_KEY })
        if (versions.length > 1) throw new DeliveryError('delivery_version_unavailable')
        prior = versions[0]
        if (prior) verifyVersion(prior, artifact.id, file, batch)
      }
      entries.push({ file, source, artifact, prior })
    }
    const committed = new Map<string, NonNullable<Output['artifacts']>[number]>()
    for (const entry of entries) {
      context.signal?.throwIfAborted()
      const { file, source } = entry
      const name = basename(file.path)
      const artifact = entry.artifact ?? await artifacts.createArtifact({
        source, kind: 'file', title: name, scope: { tenantId, organizationId, projectId, userId } })
      verifyOwner(artifact, context.scope, source)
      let version = entry.prior
      if (!version) {
        const workspaceFileRef = await content.write({ artifactId: artifact.id, buffer: file.buffer })
        const mimeType = name.endsWith('.md') ? 'text/markdown' : name.endsWith('.json') ? 'application/json'
          : name.endsWith('.txt') || name.endsWith('.log') ? 'text/plain' : 'application/octet-stream'
        context.signal?.throwIfAborted()
        const ensured = await artifacts.ensureArtifactVersion({ artifactId: artifact.id, expectedCurrentVersionId: null,
          idempotencyKey: VERSION_KEY, workspaceFileRef, fileName: name, mimeType,
          size: file.bytes, sha256: file.sha256, metadata: { loopfactoryBatchSha256: batch } })
        version = ensured.version
        verifyVersion(version, artifact.id, file, batch)
        if (ensured.outcome === 'created' && version.metadata?.loopfactoryBatchSha256 !== batch)
          throw new DeliveryError('delivery_version_unavailable')
      }
      committed.set(file.path, { id: artifact.id, versionId: version.id, name, mimeType: version.mimeType, paths: [file.path] })
    }
    return files.map(file => committed.get(file.path)!)
  }
}
