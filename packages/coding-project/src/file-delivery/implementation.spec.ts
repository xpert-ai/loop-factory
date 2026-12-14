import { randomUUID } from 'node:crypto'
import { AgentRuntimeFactoryCapability, ProjectTasksRuntimeCapability, type AgentInvocation } from '@xpert-ai/plugin-sdk'
import { fileFixture, postgresFixture } from './delivery.fixture'
import { FileImplementation } from './implementation'
import { operationRoot } from './store'
import { refs, candidateSchema } from './contracts'
import { FileImplementationSubscription } from './adapters'
import { codingIntegrations } from './runtime-handoff'

const database = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
describe.each(database ? ['sqljs', 'postgres'] : ['sqljs'])('CLI candidate provenance (%s)', engine => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  let pg: Awaited<ReturnType<typeof postgresFixture>> | undefined
  beforeAll(async () => { if (engine === 'postgres' && database) pg = await postgresFixture(database) })
  afterAll(async () => { await pg?.close() })
  beforeEach(async () => { f = await fileFixture(pg?.db) })
  afterEach(async () => { if (!pg) await f.db.destroy() })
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
      scope: { ...f.actor, projectId: scope.projectId, workspaceId: scope.workspaceId, conversationId: scope.conversationId,
        callerXpertId: scope.xpertId, parentExecutionId: scope.executionId, callerAgentKey: scope.agentKey },
      handle: { sessionId: invocationId, runId: invocationId },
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
    const inspect = jest.fn(async () => invocation), cancel = jest.fn(async () => invocation)
    const start = jest.fn(async () => { throw Error('must_not_start') })
    f.capabilities.register(AgentRuntimeFactoryCapability, { createScopedApi: () => ({
      inspect, start, cancel, respond: async () => { throw Error('unused') } }) })
    return { c, dispatch, scope, invocation, inspect, cancel, start, manifest, source, pack, bundle, candidate, directory, adapter: new FileImplementationSubscription(f.implementation) }
  }
  it('never follows a replacement dispatch on cancellation, even within the same round', async () => {
    const original = await setup(), other = await setup()
    await f.store.begin(original.c, 'implementation')
    const changed = { ...original.c, inputs: other.c.inputs }
    await expect(original.adapter.cancel(changed)).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(other.cancel).not.toHaveBeenCalled()
  })

  it('refuses a stored runtime scope from another conversation before issuing control', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    await f.store.operations.update(s.dispatch.work.operationId, { runtimeScope: { ...s.scope, conversationId: randomUUID() } })
    await expect(s.adapter.cancel(s.c)).rejects.toMatchObject({ code: 'file_runtime_scope_mismatch' })
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it.each(['subject', 'outcome', 'session', 'run', 'generation', 'status'])(
    'keeps a contradictory %s receipt uncertain and recovers on the original invocation', async change => {
      const s = await setup(), original = structuredClone(s.invocation)
      const proof = s.invocation.controlEvidence
      if (proof?.source !== 'provider') throw Error('Missing provider proof')
      if (change === 'subject') proof.subject.id = randomUUID()
      if (change === 'outcome') proof.outcome = 'cancelled'
      if (change === 'session') proof.sessionId = randomUUID()
      if (change === 'run') proof.runId = randomUUID()
      if (change === 'status') s.invocation.status = 'unknown'
      if (change === 'generation') {
        s.invocation.completionEvidence = 2
        s.invocation.executionTarget = { kind: 'provider', version: 1, generation: randomUUID() }
        proof.target = { ...s.invocation.executionTarget, generation: randomUUID() }
      }
      const before = new Map(f.memory)
      const result = await s.adapter.execute(s.c)
      expect(result).toMatchObject({ status: 'unknown', receiptKey: s.c.work.operationId })
      expect(result.control).toBeUndefined()
      expect(f.memory).toEqual(before)
      expect(await f.store.collect(s.c)).toBeNull()
      s.inspect.mockResolvedValueOnce(original)
      const recovered = new FileImplementationSubscription(new FileImplementation(f.store))
      expect(await recovered.inspect(s.c)).toMatchObject({ status: 'succeeded' })
      expect(s.inspect.mock.calls).toEqual([[original.id], [original.id]])
      expect(s.start).not.toHaveBeenCalled()
    })

  it('rejects a different invocation or scope even after a candidate has been sealed', async () => {
    const s = await setup()
    const saved = await s.adapter.execute(s.c)
    s.inspect.mockResolvedValueOnce({ ...s.invocation, id: randomUUID() })
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'unknown', code: 'file_invocation_mismatch' })
    s.inspect.mockResolvedValueOnce({ ...s.invocation, scope: { ...s.invocation.scope, projectId: randomUUID() } })
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'unknown', code: 'file_invocation_mismatch' })
    expect(await s.adapter.inspect(s.c)).toEqual(saved)
  })

  it('rechecks the pinned target on a duplicate callback', async () => {
    const s = await setup()
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'succeeded' })
    s.invocation.request.target.revision = 'other'
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'failed', code: 'file_runtime_binding_changed' })
  })

  it('waits for confirmed cancellation and never accepts another invocation’s stop receipt', async () => {
    const s = await setup()
    s.invocation.status = 'cancelling'
    delete s.invocation.controlEvidence
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelled'
    s.invocation.controlEvidence = { version: 1, source: 'host_admission', state: 'settled', scope: 'operation',
      outcome: 'cancelled', reason: 'not_started', subject: { kind: 'invocation', id: randomUUID() }, observedAt: new Date().toISOString() }
    delete s.invocation.handle
    expect(await s.adapter.cancel(s.c)).toMatchObject({ status: 'unknown' })
    s.invocation.controlEvidence.subject.id = s.invocation.id
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'cancelled', control: s.invocation.controlEvidence })
    expect(s.cancel).toHaveBeenCalledTimes(1)
    expect(s.start).not.toHaveBeenCalled()
    expect(await f.store.collect(s.c)).toBeNull()
  })

  it('converges simultaneous observations and a restarted subscriber on the same sealed candidate', async () => {
    const s = await setup()
    const receipts = await Promise.all([s.adapter.execute(s.c), s.adapter.inspect(s.c)])
    expect(receipts[0].status).toBe('succeeded')
    expect(receipts[1]).toEqual(receipts[0])
    const restart = new FileImplementationSubscription(new FileImplementation(f.store))
    const before = new Map(f.memory)
    expect(await restart.inspect(s.c)).toEqual(receipts[0])
    expect(f.memory).toEqual(before)
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it('observes an outstanding cancellation after the requirement changed, including after restart', async () => {
    const s = await setup()
    s.invocation.status = 'running'
    delete s.invocation.controlEvidence
    const id = s.c.work.operationId
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelling'
    expect(await s.adapter.cancel(s.c, id)).toMatchObject({ status: 'pending' })
    await f.store.cases.update(f.row.id, { revision: 2 })
    const resumed = new FileImplementationSubscription(new FileImplementation(f.store))
    expect(await resumed.inspect(s.c, id)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelled'
    s.invocation.controlEvidence = { version: 1, source: 'provider', state: 'settled', scope: 'operation',
      outcome: 'cancelled', sessionId: s.invocation.id, runId: s.invocation.id, receiptKey: s.invocation.id,
      subject: { kind: 'invocation', id: s.invocation.id }, observedAt: new Date().toISOString() }
    expect(await resumed.inspect(s.c, id)).toMatchObject({ status: 'cancelled', control: s.invocation.controlEvidence })
    expect(s.cancel).toHaveBeenCalledTimes(1)
    expect(s.inspect).toHaveBeenCalledTimes(3)
    expect(s.start).not.toHaveBeenCalled()
    expect((await f.store.operation(s.c, id)).outputs).toBeNull()
  })

  it('checks the operation receipt key before contacting the runtime', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    await expect(s.adapter.cancel(s.c, randomUUID())).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(await s.adapter.inspect(s.c, randomUUID())).toMatchObject({ status: 'failed', code: 'file_operation_identity_conflict' })
    expect(s.inspect).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it('does not write candidate files after a late success in a superseded round', async () => {
    const s = await setup(), before = new Map(f.memory)
    await f.store.begin(s.c, 'implementation')
    f.supersede()
    expect(await s.adapter.inspect(s.c, s.c.work.operationId)).toMatchObject({ status: 'failed', code: 'file_operation_not_active' })
    expect(f.memory).toEqual(before)
  })

  it('accepts a settled v2 provider proof only with its original target generation', async () => {
    const s = await setup()
    const proof = s.invocation.controlEvidence
    if (proof?.source !== 'provider') throw Error('Missing provider proof')
    s.invocation.completionEvidence = 2
    s.invocation.executionTarget = { version: 1, kind: 'provider', generation: randomUUID() }
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'unknown', code: 'file_control_mismatch' })
    proof.target = structuredClone(s.invocation.executionTarget)
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'succeeded', control: proof })
  })

  it('keeps a settled success without a result open until the same invocation supplies it', async () => {
    const s = await setup()
    s.inspect.mockResolvedValueOnce({ ...s.invocation, result: undefined })
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'unknown', code: 'file_implementation_result_missing' })
    expect(await f.store.collect(s.c)).toBeNull()
    expect(await s.adapter.inspect(s.c, s.c.work.operationId)).toMatchObject({ status: 'succeeded' })
    expect(s.start).not.toHaveBeenCalled()
  })

  it('does not cancel or inspect after membership is revoked', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    f.revoke()
    await expect(s.adapter.cancel(s.c, s.c.work.operationId)).rejects.toThrow('project_denied')
    await expect(s.adapter.inspect(s.c, s.c.work.operationId)).rejects.toThrow('project_denied')
    expect(s.cancel).not.toHaveBeenCalled()
    expect(s.inspect).not.toHaveBeenCalled()
  })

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
      scope: { ...f.actor, projectId: f.projectId, workspaceId: caller.workspaceId, callerAgentKey: caller.agentKey,
        conversationId: c.executor.conversationId, callerXpertId: c.executor.xpertId }, request: { target } }) }) })
    const input = { operationId: row.id, taskId, executionId }, saved = await f.implementation.register(c, caller, input)
    expect(await f.implementation.register(c, caller, input)).toEqual(saved)
    await expect(f.implementation.register(c, { ...caller, workspaceId: randomUUID() }, input))
      .rejects.toMatchObject({ code: 'file_runtime_scope_mismatch' })
    expect(pin).toHaveBeenCalledTimes(1)
    const stored = await f.store.operation(c, row.id)
    expect(stored.runtimeBinding).toMatchObject({ version: 1, target: { provider: 'another-runtime' }, contribution: pin.mock.results[0].value })
  })
})
