// Delivery reads the original sandbox only. Artifact bytes are isolated from mutable Project files;
// a fixed version key rejects changed content after a lost response instead of silently replacing it.
import { Inject, Injectable } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { basename } from 'node:path'
import { AgentSandboxProcessCapability, ArtifactsRuntimeCapability, ArtifactContentRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN, agentOutputDeliverySchema, AGENT_TASK_REPORT_MAX_BYTES,
  type RuntimeCapabilityRegistry, type AgentRuntimeContext, type AgentRuntimeHandle,
  type AgentRuntimeDeliveryRecovery, type AgentInvocationResult } from '@xpert-ai/plugin-sdk'
import { receiptFor } from './handoff.js'

type Context = Pick<AgentRuntimeContext, 'invocationId' | 'scope' | 'capabilities' | 'signal'>
type Output = Pick<AgentInvocationResult, 'text' | 'report' | 'export' | 'artifacts'>
const MAX_FILE = 4 * 1024 * 1024, MAX_TOTAL = 24 * 1024 * 1024
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
class DeliveryError extends Error { constructor(readonly code: string) { super(code) } }

@Injectable()
export class CodingOutputDelivery {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}
  async collect(handle: AgentRuntimeHandle, request: AgentRuntimeDeliveryRecovery, context: Context): Promise<Output> {
    const receipt = receiptFor(handle, context.invocationId)
    const delivery = agentOutputDeliverySchema.parse(request.delivery)
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const output: Output = { text: request.result.text, report: request.result.report,
      export: request.result.export, artifacts: request.result.artifacts }
    const read = async (path: string, limit: number) => {
      context.signal?.throwIfAborted()
      try {
        const file = await sandbox.readFile(receipt, path, limit)
        if (file.buffer.byteLength > limit) throw new DeliveryError('delivery_file_too_large')
        if (hash(file.buffer) !== file.sha256) throw new DeliveryError('delivery_digest_mismatch')
        return { path, buffer: Buffer.from(file.buffer), sha256: file.sha256 }
      } catch (error) {
        if (error instanceof DeliveryError) throw error
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
          throw new DeliveryError(`delivery_file_missing:${path}`)
        throw new DeliveryError('delivery_file_unavailable')
      }
    }
    if (delivery.reportPath && output.report?.status !== 'completed') {
      try {
        const file = await read(delivery.reportPath, AGENT_TASK_REPORT_MAX_BYTES)
        const text = file.buffer.toString('utf8')
        output.text = text
        output.report = text.trim() ? { status: 'completed', path: delivery.reportPath, sha256: file.sha256 }
          : { status: 'failed', path: delivery.reportPath, code: 'report_empty' }
      } catch {
        output.report = { status: 'failed', path: delivery.reportPath, code: 'report_unavailable' }
      }
    }
    if (delivery.mode === 'none') return { ...output, export: { mode: 'none', status: 'not_requested' } }
    if (delivery.mode !== 'files') return { ...output, export: { mode: delivery.mode, status: 'unavailable', error: 'delivery_mode_unsupported' } }
    if (output.export?.status === 'completed') return output
    try {
      if (!context.scope.projectId) throw new DeliveryError('delivery_project_required')
      const paths = [...new Set([...(delivery.paths ?? request.paths ?? []), ...(delivery.reportPath ? [delivery.reportPath] : [])])]
      if (!paths.length) throw new DeliveryError('delivery_selection_required')
      if (paths.length > 30) throw new DeliveryError('delivery_file_count_limit')
      if (new Set(paths.map(path => basename(path))).size !== paths.length) throw new DeliveryError('delivery_duplicate_names')
      // Read the whole bounded selection before creating any versions.
      const files = []
      let size = 0
      for (const path of paths) {
        const file = await read(path, MAX_FILE)
        size += file.buffer.length
        if (size > MAX_TOTAL) throw new DeliveryError('delivery_total_too_large')
        files.push(file)
      }
      const artifacts = this.capabilities.require(ArtifactsRuntimeCapability)
      const content = this.capabilities.require(ArtifactContentRuntimeCapability)
      const committed = []
      for (const file of files) {
        const name = basename(file.path)
        const artifact = await artifacts.createArtifact({
          source: { pluginName: '@xpert-ai/plugin-loopfactory', resourceType: 'coding-output',
            resourceId: `${context.invocationId}:${hash(Buffer.from(file.path))}` },
          kind: 'file', title: name,
          scope: { tenantId: context.scope.tenantId, organizationId: context.scope.organizationId,
            projectId: context.scope.projectId, userId: context.scope.userId }
        })
        const prior = await artifacts.listArtifactVersions({ artifactId: artifact.id, idempotencyKey: 'delivery-v1' })
        if (prior.some(version => version.sha256 !== file.sha256 || version.size !== file.buffer.length))
          throw new DeliveryError('delivery_source_changed')
        const workspaceFileRef = await content.write({ artifactId: artifact.id, buffer: file.buffer })
        const mimeType = name.endsWith('.md') ? 'text/markdown' : name.endsWith('.json') ? 'application/json'
          : name.endsWith('.txt') || name.endsWith('.log') ? 'text/plain' : 'application/octet-stream'
        const { version } = await artifacts.ensureArtifactVersion({ artifactId: artifact.id,
          idempotencyKey: 'delivery-v1', workspaceFileRef, fileName: name, mimeType,
          size: file.buffer.length, sha256: file.sha256 })
        committed.push({ id: artifact.id, versionId: version.id, name, mimeType, paths: [file.path] })
      }
      return { ...output, artifacts: committed, export: { mode: 'files', status: 'completed' } }
    } catch (error) {
      return { ...output, export: { mode: 'files', status: 'failed',
        error: error instanceof DeliveryError ? error.code : 'artifact_commit_unavailable' } }
    }
  }
}
