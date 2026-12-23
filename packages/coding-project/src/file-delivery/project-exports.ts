import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { IsNull, Raw } from 'typeorm'
import type { AgentInvocation, AgentInvocationApi, ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import { ArtifactsRuntimeCapability } from '@xpert-ai/plugin-sdk'
import type { VerifiedProjectExport } from '@loopfactory/runtimes/extensions'
import { readDeliveryArtifact } from '../delivery-artifact'
import { canonical } from '../constants'
import { FileDeliveryError } from './contracts'
import { codingIntegrations } from './runtime-handoff'
import { operationRoot, where, type FileDeliveryStore } from './store'

type Operation = Awaited<ReturnType<FileDeliveryStore['operation']>>
type Actor = ProjectPipelineContext['actor']

export function sourceActor(actor: Actor) {
  return { tenantId: actor.tenantId, userId: actor.userId, organizationId: actor.organizationId ?? null }
}

export function projectDelivery(row: Operation) {
  const directory = `${operationRoot(row.caseId, row.id)}/handoff/${row.context.work.generation}`
  return { directory, delivery: { mode: 'files' as const,
    paths: [`${directory}/candidate.json`, `${directory}/result.json`], reportPath: `${directory}/report.md` } }
}

export async function selectSource(store: FileDeliveryStore, actor: Actor, row: Operation) {
  const id = row.context.parameters.codingSource
  if (id === undefined || id === 'auto') return
  const catalog = store.capabilities.require(codingIntegrations)
  const scope = sourceActor(actor)
  const options = (await catalog.sources(scope)).filter(source => source.descriptor.id === id)
  if (options.length !== 1) throw new FileDeliveryError('file_runtime_source_unavailable')
  const { runtime } = options[0].descriptor
  const pin = catalog.pin(scope, runtime)
  if (pin.id !== id) throw new FileDeliveryError('file_runtime_source_mismatch')
  return { runtime, pin, source: catalog.projectSource(scope, pin) }
}

// A negative selection is diagnostic only. It cannot prove that a task was
// never launched, authorize a retry, or replace a registered invocation.
const deniedSelection = { version: 1, code: 'file_runtime_not_authorized' } as const
export function selectionDenied(row: Operation) {
  return row.phase === 'implementation' && !row.runtimeScope && !row.outputs &&
    isDeepStrictEqual(row.runtimeBinding, deniedSelection)
}

export async function resolveSource(store: FileDeliveryStore, actor: Actor, row: Operation, api?: Pick<AgentInvocationApi, 'listManaged' | 'resolveManaged'>,
  mode: 'select' | 'inspect' = 'select') {
  const selected = await selectSource(store, actor, row)
  if (!selected) return
  if (!api?.resolveManaged || !api.listManaged) throw new FileDeliveryError('file_runtime_scoped_api_required')
  const { provider, reference } = selected.runtime
  const options = (await api.listManaged()).filter(item => item.provider === provider && item.reference === reference)
  const unbound = { ...where({ actor, projectId: row.projectId }), id: row.id, phase: 'implementation',
    runtimeScope: IsNull(), outputs: IsNull() }
  if (options.length !== 1) {
    if (mode === 'select' && row.phase === 'implementation' && !row.runtimeBinding)
      await store.operations.update({ ...unbound, runtimeBinding: IsNull() }, { runtimeBinding: deniedSelection })
    throw new FileDeliveryError(deniedSelection.code)
  }
  const target = await api.resolveManaged({ provider, reference })
  if (target.provider !== provider || target.reference !== reference || !target.bindingId)
    throw new FileDeliveryError('file_runtime_source_mismatch')
  if (mode === 'select' && selectionDenied(row)) {
    const denied = Raw(column => `${column} = :denied`, { denied: JSON.stringify(deniedSelection) })
    await store.operations.update({ ...unbound, runtimeBinding: denied }, { runtimeBinding: null })
  }
  return { bindingId: target.bindingId, provider, reference, revision: target.revision }
}

export function assertDelivery(row: Operation, invocation: AgentInvocation) {
  if (canonical(invocation.request.input.delivery ?? null) !== canonical(projectDelivery(row).delivery))
    throw new FileDeliveryError('file_handoff_selection_mismatch')
}

// The runtime returns references, never trusted paths or model-provided Invocation identities.
export async function readProjectExports(store: FileDeliveryStore, c: ProjectPipelineContext, row: Operation,
  invocation: AgentInvocation, source: string): Promise<VerifiedProjectExport> {
  assertDelivery(row, invocation)
  const { directory, delivery } = projectDelivery(row)
  const result = invocation.result
  const expected = [...delivery.paths, delivery.reportPath]
  if (result?.export?.status !== 'completed' || result.export.mode !== 'files' ||
      result.report?.status !== 'completed' || result.report.path !== delivery.reportPath ||
      result.artifacts?.length !== expected.length)
    throw new FileDeliveryError('file_handoff_export_incomplete')
  const api = store.capabilities.require(ArtifactsRuntimeCapability)
  const files: VerifiedProjectExport['artifacts'] = []
  let decision: unknown
  for (const path of expected) {
    const ref = result.artifacts.find(a => a.paths?.length === 1 && a.paths[0] === path)
    if (!ref?.id || !ref.versionId) throw new FileDeliveryError('file_handoff_version_missing')
    const { artifact, version, reference, buffer } = await readDeliveryArtifact(api, c, {
      artifactId: ref.id, versionId: ref.versionId
    })
    const hash = createHash('sha256').update(JSON.stringify({ mode: 'files', paths: [path] })).digest('hex')
    if (artifact.userId !== invocation.scope.userId || artifact.pluginName !== source ||
        artifact.resourceType !== 'agent-invocation-output' || artifact.resourceId !== `${invocation.id}:${hash}` ||
        version.sha256 !== reference.sha256 || buffer.length === 0 || buffer.length > 256 * 1024 ||
        (path === delivery.reportPath && result.report.sha256 !== reference.sha256))
      throw new FileDeliveryError('file_handoff_export_mismatch')
    const file = { path, bytes: buffer.length, sha256: reference.sha256 }
    await store.files.verified(c, file)
    const name = path.slice(directory.length + 1)
    if (name === 'result.json') {
      try { decision = JSON.parse(buffer.toString('utf8')) }
      catch { throw new FileDeliveryError('file_handoff_result_invalid') }
    }
    files.push({ ...file, path: name })
  }
  return { directory, operationId: row.id, result: decision, artifacts: files }
}
