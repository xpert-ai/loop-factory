import { randomUUID } from 'node:crypto'
import { AgentRuntimeFactoryCapability, ProjectTasksRuntimeCapability, type AgentInvocation } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { operationRoot } from './store'
import { refs, candidateSchema } from './contracts'
import { FileImplementationSubscription } from './adapters'
import { codingIntegrations } from './runtime-handoff'

describe('CLI candidate provenance', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(async () => { await f.db.destroy() })
  async function setup(extension = false) {
    const dispatch = f.context(); await f.store.begin(dispatch, 'dispatch')
    const invocationId = randomUUID(), directory = extension ? `external-evidence/${invocationId}` : `.agent-invocations/${invocationId}`
    const root = `${operationRoot(f.row.id, dispatch.work.operationId)}/work`
    const scope = { ...f.actor, projectId: f.projectId, xpertId: dispatch.executor.xpertId, workspaceId: dispatch.executor.workspaceId,
      executionId: dispatch.executor.executionId, conversationId: dispatch.executor.conversationId, agentKey: 'developer' }
    await f.store.operations.update(dispatch.work.operationId, { runtimeScope: scope })
    const receipt = await f.store.seal(dispatch, { dispatch: { schemaRef: refs.dispatchSchema, value: { schemaVersion: 1,
      operationId: dispatch.work.operationId, taskId: randomUUID(), executionId: randomUUID(), invocationId, summary: 'delegated' } } })
    const c = f.context({ dispatch: { kind: 'evidence', value: receipt.dispatch } })
    const source = await f.files.put(c, `${root}/index.js`, Buffer.from('module.exports = 1\n'))
    const pack = await f.files.put(c, `${root}/package.tgz`, Buffer.from('original-package'))
    const bundle = await f.files.putJson(c, `${root}/review-bundle.json`, { requestId: randomUUID(), repository: 'fixture', title: 'Candidate',
      baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), instructions: '',
      files: [{ filename: 'index.js', status: 'added', additions: 1, deletions: 0, patch: '@@ -0,0 +1 @@\n+module.exports = 1' }],
      sources: [{ path: 'index.js', base: null, head: 'module.exports = 1\n' }] })
    const manifest = { schemaVersion: 1, operationId: dispatch.work.operationId, summary: 'Implementation done',
      files: [{ ...source, path: 'index.js', kind: 'source' }, { ...pack, path: 'package.tgz', kind: 'package' }],
      reviewBundle: { ...bundle, path: 'review-bundle.json' } }
    const candidate = await f.files.putJson(c, `${directory}/candidate.json`, manifest)
    const report = await f.files.put(c, `${directory}/report.md`, Buffer.from('Implemented and tested'))
    const invocation: AgentInvocation = { id: invocationId, status: 'succeeded', revision: 1,
      scope: { ...f.actor, parentExecutionId: dispatch.executor.executionId, callerAgentKey: 'developer' },
      request: { target: { bindingId: 'codex', provider: 'loopfactory-codex', revision: '1', reference: 'codex', configuration: {} }, callId: 'fixture', input: { prompt: 'Implement' } },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      controlEvidence: { version: 1, source: 'provider', subject: { kind: 'invocation', id: invocationId }, scope: 'operation', state: 'settled',
        outcome: 'succeeded', sessionId: invocationId, runId: invocationId, receiptKey: invocationId, observedAt: new Date().toISOString() },
      result: { text: 'done', data: { invocationId, executionDirectory: `/workspace/${directory}`, decision: 'completed', summary: 'Done',
        artifacts: [{ ...report, path: 'report.md' }, { ...candidate, path: 'candidate.json' }] } } }
    {
      if (extension) invocation.request.target = { bindingId: randomUUID(), provider: 'unseen-runtime', revision: 'r2', reference: 'new-profile', configuration: {} }
      const { configuration, ...target } = invocation.request.target
      const contribution = { id: extension ? 'unseen-source' : 'loopfactory-codex-files', contractVersion: 1 as const,
        source: { kind: 'plugin' as const, scopeKey: 'system:global', pluginName: extension ? 'synthetic-adapter' : '@xpert-ai/plugin-loopfactory', pluginVersion: '1.0.0' } }
      await f.store.operations.update(dispatch.work.operationId, { runtimeBinding: { version: 1, target, contribution } })
      f.capabilities.register(codingIntegrations, { sources: async () => [], pin: () => { throw Error('must_not_repin') },
        readHandoff: (actor, pin, observed) => {
          expect(actor).toEqual(f.actor); expect(pin).toEqual(contribution); expect(observed.id).toBe(invocationId)
          return { invocationId, directory, decision: 'completed', summary: 'External receipt',
            artifacts: [{ ...report, path: 'report.md' }, { ...candidate, path: 'candidate.json' }] }
        } })
    }
    f.capabilities.register(AgentRuntimeFactoryCapability, { createScopedApi: () => ({ inspect: async () => invocation,
      start: async () => { throw Error('must_not_start') }, cancel: async () => { throw Error('unused') }, respond: async () => { throw Error('unused') } }) })
    return { c, dispatch, scope, invocation, manifest, source, pack, bundle, candidate, directory, adapter: new FileImplementationSubscription(f.implementation) }
  }
  it('seals only the manifest named and hashed by the successful CLI receipt', async () => {
    const s = await setup(), result = await s.adapter.execute(s.c)
    expect(result.status).toBe('succeeded')
    // A subscription cannot claim the host's separately reserved native Runtime intent.
    expect(result.execution).toBeUndefined()
    expect(result.control).toEqual(s.invocation.controlEvidence)
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    expect(value.invocationId).toBe(s.invocation.id)
    expect(value.files.map(file => file.sha256)).toEqual([s.source.sha256, s.pack.sha256])
    expect(await s.adapter.inspect(s.c)).toEqual(result)
  })
  it('does not report success again after the sealed candidate package was changed', async () => {
    const s = await setup(), result = await s.adapter.execute(s.c)
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    const pack = value.files.find(item => item.kind === 'package')!
    f.memory.set(pack.path, Buffer.alloc(pack.bytes))
    await expect(s.adapter.inspect(s.c)).resolves.toMatchObject({ status: 'failed', code: 'sealed_file_changed' })
  })
  it('rejects an unpinned runtime instead of interpreting a legacy result directly', async () => {
    const s = await setup()
    await f.store.operations.update(s.dispatch.work.operationId, { runtimeBinding: null })
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_handoff_invalid' })
  })
  it('refuses a changed candidate manifest even if an unrelated working copy exists', async () => {
    const s = await setup()
    f.memory.set(s.candidate.path, Buffer.from(JSON.stringify({ ...s.manifest, summary: 'Changed after CLI completion' })))
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_too_large' })
  })
  it('refuses candidate bytes that no longer match the CLI-pinned manifest', async () => {
    const s = await setup(); f.memory.set(s.source.path, Buffer.from('module.exports = 2\n'))
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'sealed_file_changed' })
  })
  it('never interprets successful status without process settlement as a completed candidate', async () => {
    const s = await setup(); delete s.invocation.controlEvidence
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    expect(await f.store.collect(s.c)).toBeNull()
  })
  it('accepts an unknown runtime through its pinned adapter while verifying the original candidate bytes', async () => {
    const s = await setup(true), result = await s.adapter.execute(s.c)
    expect(result.status).toBe('succeeded')
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    expect(value.files.map(file => file.sha256)).toEqual([s.source.sha256, s.pack.sha256])
  })
  it('does not reinterpret missing extensions or changed runtime bindings as a new execution', async () => {
    const s = await setup(true)
    s.invocation.request.target.revision = 'other'
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_runtime_binding_changed' })
    s.invocation.request.target.revision = 'r2'
    f.capabilities.register(codingIntegrations, { sources: async () => [], pin: () => { throw Error('must_not_repin') },
      readHandoff: () => { throw Error('coding_extension_unavailable') } })
    await expect(s.adapter.inspect(s.c)).rejects.toThrow('coding_extension_unavailable')
    expect(await f.store.collect(s.c)).toBeNull()
  })
  it('pins an arbitrary execution/source before sealing a new dispatch and never repins an existing receipt', async () => {
    const c = f.context(), row = await f.store.begin(c, 'dispatch')
    const invocationId = randomUUID(), taskId = randomUUID(), executionId = randomUUID()
    const caller = { ...f.actor, projectId: f.projectId, xpertId: c.executor.xpertId, workspaceId: c.executor.workspaceId,
      executionId: c.executor.executionId, conversationId: c.executor.conversationId, agentKey: 'developer' }
    const target = { bindingId: randomUUID(), provider: 'another-runtime', revision: '1', reference: 'another-profile', configuration: {} }
    const pin = jest.fn(() => ({ id: 'new-contribution', contractVersion: 1 as const,
      source: { kind: 'plugin' as const, scopeKey: 'system:global', pluginName: 'new-adapter', pluginVersion: '1.0.0' } }))
    f.capabilities.register(codingIntegrations, { sources: async () => [], pin, readHandoff: () => { throw Error('unused') } })
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => ({ executions: [{ id: executionId, taskId, invocationId }] }) })
    f.capabilities.register(AgentRuntimeFactoryCapability.id, { createScopedApi: () => ({ inspect: async () => ({ id: invocationId,
      scope: { ...f.actor, projectId: f.projectId, conversationId: c.executor.conversationId, callerXpertId: c.executor.xpertId }, request: { target } }) }) })
    const input = { operationId: row.id, taskId, executionId }, saved = await f.implementation.register(c, caller, input)
    expect(await f.implementation.register(c, caller, input)).toEqual(saved)
    expect(pin).toHaveBeenCalledTimes(1)
    const stored = await f.store.operation(c, row.id)
    expect(stored.runtimeBinding).toMatchObject({ version: 1, target: { provider: 'another-runtime' }, contribution: pin.mock.results[0].value })
  })
})
