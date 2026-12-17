import { randomUUID } from 'node:crypto'
import { HttpException, Logger } from '@nestjs/common'
import { WorkflowNodeTypeEnum, type TMessageContentResourceCard } from '@xpert-ai/contracts'
import { ProjectAccessRuntimeCapability, ProjectFilesRuntimeCapability, ProjectPipelineCatalogRuntimeCapability,
  ProjectPipelineCommandsRuntimeCapability, ProjectPipelinesRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { caseRoot, FileDeliveryStore } from './store'
import { fileFixture, postgresFixture } from './delivery.fixture'
import { fileConfiguration } from './pipeline'
import { FileDeliveryMiddleware } from './middleware'

const database = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
const engines = database ? ['sqljs', 'postgres'] : ['sqljs']
describe.each(engines)('entry start discovery and recovery receipts (%s)', engine => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  let pg: Awaited<ReturnType<typeof postgresFixture>> | undefined
  beforeAll(async () => { if (engine === 'postgres' && database) pg = await postgresFixture(database) })
  afterAll(async () => { await pg?.close() })
  beforeEach(async () => { f = await fileFixture(pg?.db) })
  afterEach(async () => { if (!pg) await f.db.destroy() })
  const input = { requestKey: 'stable-user-request', title: 'Package', requirement: 'Deliver the complete requested package.' }
  function setup() {
    const { nativeModelBudgetPolicy: _policy, ...configuration } = structuredClone(fileConfiguration)
    for (const value of Object.values(configuration.binding.executorBindings ?? {}))
      if (value.kind === 'assistant') value.selectionKey = randomUUID()
    const binding = { id: randomUUID(), revision: 1, createdAt: new Date().toISOString(), configuration }
    const list = jest.fn(async () => ({ items: [binding], next: null }))
    const lookup = jest.fn(async (_c, id: string) => {
      if (id !== binding.id) throw new HttpException('Not Found', 404)
      return binding
    })
    const unexpected = () => { throw Error('unused') }
    f.capabilities.register(ProjectPipelineCatalogRuntimeCapability, { bindings: list, binding: lookup,
      list: unexpected, configure: unexpected })
    const start = jest.spyOn(f.capabilities.require(ProjectPipelineCommandsRuntimeCapability), 'start')
      .mockResolvedValue({ instanceId: randomUUID(), runId: randomUUID(), roundId: randomUUID(), revision: 1 })
    const middleware = new FileDeliveryMiddleware(f.store, f.stages, f.implementation).createMiddleware({ role: 'entry' }, {
      ...f.actor, projectId: f.projectId, conversationId: randomUUID(), xpertId: randomUUID(),
      node: { id: randomUUID(), key: 'files', type: WorkflowNodeTypeEnum.MIDDLEWARE, provider: 'loopfactory-file-delivery' },
      tools: new Map(), runtime: { capabilities: f.capabilities, createModelClient: unexpected, wrapWorkflowNodeExecution: unexpected }
    })
    const startTool = middleware.tools!.find(tool => tool.name === 'file_delivery_start')!
    const getTool = middleware.tools!.find(tool => tool.name === 'file_delivery_get')!
    const reviseTool = middleware.tools!.find(tool => tool.name === 'file_delivery_revise')!
    return { binding, list, lookup, start, startTool, getTool, reviseTool,
      call: async (args = input) => JSON.parse(await startTool.invoke(args)) }
  }

  it('reports a current native model denial without retrying, revising or changing the budget', async () => {
    const api = f.capabilities.require(ProjectPipelinesRuntimeCapability), s = setup()
    const graph = await api.graph(f.scope, f.row.instanceId)
    const nativeModelBudget = { scope: 'instance_native_llm' as const,
      policy: { maxCalls: 10, maxTokens: 1000, reservationTokens: 100 },
      calls: 3, heldCalls: 1, actualTokens: 600, chargedAndReservedTokens: 720, admissionBlocked: true }
    const denial = { id: randomUUID(), source: 'model_budget' as const, state: 'open' as const, kind: 'blocked' as const,
      revision: 1, nodeInstanceId: graph.nodes[0].id, generation: graph.round.generation, inputDigest: graph.round.inputDigest,
      reasonCode: 'MODEL_BUDGET_EXCEEDED', outcomes: [], inputEvidence: [] }
    graph.statistics = { ...graph.statistics, nativeModelBudget }
    graph.attentions = [denial]
    graph.runState = 'waiting'
    jest.spyOn(api, 'graph').mockResolvedValue(graph)
    const query = async () => JSON.parse(await s.getTool.invoke({ caseId: f.row.id }))
    expect(await query()).toMatchObject({ nativeModelBudget, blockers: [denial], nextAction: 'report_model_budget_blocker',
      requirementState: 'current', revision: 1, runState: 'waiting' })
    graph.attentions = [{ ...denial, state: 'resolved' }, { ...denial, generation: 2 }, { ...denial, inputDigest: '0'.repeat(64) }]
    expect(await query()).toMatchObject({ nativeModelBudget, nextAction: 'observe_pipeline' })
    graph.statistics.nativeModelBudget = { ...nativeModelBudget, admissionBlocked: false }
    graph.attentions = []
    expect(await query()).toMatchObject({ nativeModelBudget: { admissionBlocked: false }, nextAction: 'observe_pipeline' })
    expect(s.start).not.toHaveBeenCalled()
    expect(f.nextRound).not.toHaveBeenCalled()
    expect(await f.store.operations.countBy({ caseId: f.row.id })).toBe(0)
  })

  it('does not invent a budget on a host without native budget statistics', async () => {
    const result = await f.store.progress(f.scope, f.row.id)
    expect(result).not.toHaveProperty('nativeModelBudget')
    expect(result.nextAction).toBe('observe_pipeline')
  })

  it('selects only 1.1 for new cases and preserves a previously pinned 1.0 case on replay', async () => {
    const s = setup()
    const previous = structuredClone(s.binding)
    previous.id = randomUUID()
    previous.configuration.binding.templateRef = 'loopfactory.package-local@1.0.0'
    previous.configuration.template.version = '1.0.0'
    s.list.mockResolvedValue({ items: [previous, s.binding], next: null })
    s.lookup.mockImplementation(async (_c, id) => id === previous.id ? previous : s.binding)
    const explicit = { ...input, bindingId: previous.id }
    expect(await s.call(explicit)).toMatchObject({ code: 'file_pipeline_binding_mismatch', outcome: 'not_applied' })
    expect(s.start).not.toHaveBeenCalled()
    const first = await s.call()
    expect(first.nextAction).toBe('observe_pipeline')
    expect(s.lookup.mock.calls.at(-1)?.[1]).toBe(s.binding.id)
    // Simulate a previously persisted case bound before the template upgrade.
    await f.store.cases.update(first.caseId, { bindingId: previous.id })
    expect(await s.call()).toMatchObject({ caseId: first.caseId, instanceId: first.instanceId })
    expect(s.lookup.mock.calls.at(-1)?.[1]).toBe(previous.id)
    expect(s.start).toHaveBeenCalledTimes(1)
  })

  it('rejects a fabricated binding before writes, then starts exactly one case with the original key', async () => {
    const s = setup(), initialCases = await f.store.cases.count(), initialFiles = new Map(f.memory)
    const bad = { ...input, bindingId: '00000000-0000-0000-0000-000000000001' }
    const failed = await s.call(bad)
    expect(failed).toMatchObject({ ok: false, code: 'file_pipeline_binding_unavailable', phase: 'binding_lookup',
      outcome: 'not_applied', requestKey: input.requestKey, platformStatus: 404, nextAction: 'inspect_configuration',
      inspection: { tool: 'loopfactory_preflight', arguments: {} } })
    expect(s.list).not.toHaveBeenCalled() // Explicit IDs are never silently replaced.
    expect(s.start).not.toHaveBeenCalled()
    expect(await f.store.cases.count()).toBe(initialCases)
    expect(f.memory).toEqual(initialFiles)
    const first = await s.call()
    expect(first.nextAction).toBe('observe_pipeline')
    expect(await s.call()).toMatchObject({ caseId: first.caseId, instanceId: first.instanceId })
    expect(await f.store.cases.count()).toBe(initialCases + 1)
    expect(s.start).toHaveBeenCalledTimes(1)
    expect(s.lookup.mock.calls.at(-1)?.[1]).toBe(s.binding.id)
  })

  it('emits a stable resource card for the committed instance, including idempotent starts', async () => {
    const s = setup(), events: TMessageContentResourceCard[] = []
    const config = { callbacks: [{ handleCustomEvent: (_name: string, data: TMessageContentResourceCard) => { events.push(data) } }] }
    const first = JSON.parse(await s.startTool.invoke(input, config))
    const repeated = JSON.parse(await s.startTool.invoke(input, config))
    expect(first.entryCardSent).toBe(true)
    expect(repeated).toMatchObject({ caseId: first.caseId, instanceId: first.instanceId, entryCardSent: true })
    expect(s.start).toHaveBeenCalledTimes(1)
    expect(events).toHaveLength(2)
    expect(events[0]).toEqual(events[1])
    expect(events[0]).toMatchObject({ type: 'resource_card', data: {
      resource: { namespace: 'coding_project', type: 'package-pipeline', id: first.caseId },
      title: input.title,
      open: { target: 'assistant.project', projectId: f.projectId, viewKey: 'platform.project-tasks__timeline',
        parameters: { initialTab: 'pipeline', pipelineInstanceId: first.instanceId } }
    } })
    // Keep the instance selected while later rounds remain observable.
    expect(events[0].data.open).not.toHaveProperty('parameters.pipelineRoundId')
  })

  it('preserves a successful start when the card stream fails, without a second native start', async () => {
    const s = setup(), warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    try {
      const result = JSON.parse(await s.startTool.invoke(input, { callbacks: [{
        raiseError: true, awaitHandlers: true,
        handleCustomEvent: async () => { throw Error('disconnected display stream') }
      }] }))
      expect(result).toMatchObject({ nextAction: 'observe_pipeline', entryCardSent: false })
      expect(result.ok).not.toBe(false)
      expect((await s.getTool.invoke({ caseId: result.caseId }))).toContain(result.instanceId)
      expect(s.start).toHaveBeenCalledTimes(1)
    } finally { warn.mockRestore() }
  })

  it('does not emit a pipeline card when the start outcome is unknown', async () => {
    const s = setup(), event = jest.fn()
    s.start.mockRejectedValue(new HttpException('Timeout', 504))
    const result = JSON.parse(await s.startTool.invoke(input, { callbacks: [{ handleCustomEvent: event }] }))
    expect(result).toMatchObject({ outcome: 'unknown', nextAction: 'inspect_request_outcome' })
    expect(event).not.toHaveBeenCalled()
    expect(s.start).toHaveBeenCalledTimes(1)
  })

  it.each([0, 2])('reports %i available bindings without inventing a selection', async count => {
    const s = setup(), initialFiles = new Map(f.memory)
    s.list.mockResolvedValue({ items: Array.from({ length: count }, () => ({ ...s.binding, id: randomUUID() })), next: null })
    expect(await s.call()).toMatchObject({ code: 'file_pipeline_binding_required', phase: 'binding_selection',
      outcome: 'not_applied', nextAction: 'inspect_configuration' })
    expect(s.lookup).not.toHaveBeenCalled()
    expect(s.start).not.toHaveBeenCalled()
    expect(f.memory).toEqual(initialFiles)
  })

  it('preserves access denial and does not propose another project or binding', async () => {
    const s = setup()
    jest.spyOn(f.capabilities.require(ProjectAccessRuntimeCapability), 'assertEdit')
      .mockRejectedValue(new HttpException({ message: 'sensitive details must not reach the model' }, 403))
    const failed = await s.call()
    expect(failed).toMatchObject({ phase: 'project_access', outcome: 'not_applied', platformStatus: 403,
      nextAction: 'report_access_denied' })
    expect(failed.inspection).toBeUndefined()
    expect(JSON.stringify(failed)).not.toContain('sensitive details')
    expect(s.list).not.toHaveBeenCalled()
    expect(s.start).not.toHaveBeenCalled()
  })

  it('keeps the existing case identity when its pinned binding becomes unavailable', async () => {
    const s = setup(), first = await s.call()
    s.lookup.mockRejectedValue(new HttpException('Not Found', 404))
    const failed = await s.call()
    expect(failed).toMatchObject({ outcome: 'not_applied', caseId: first.caseId, instanceId: first.instanceId,
      nextAction: 'read_existing_case', inspection: { tool: 'file_delivery_get', arguments: { caseId: first.caseId } } })
    expect(s.start).toHaveBeenCalledTimes(1)
    expect(s.list).toHaveBeenCalledTimes(1)
  })

  it('returns an authorized lookup for a lost start receipt without claiming the pipeline did not start', async () => {
    const s = setup(), initialCases = await f.store.cases.count()
    s.start.mockRejectedValue(new HttpException({ code: 'GATEWAY_TIMEOUT', secret: 'private response' }, 504))
    const failed = await s.call()
    expect(failed).toMatchObject({ code: 'GATEWAY_TIMEOUT', phase: 'start', outcome: 'unknown', requestKey: input.requestKey,
      nextAction: 'inspect_request_outcome', inspection: { tool: 'file_delivery_get' } })
    expect(failed.caseId).toBeUndefined() // A lookup is not a claim that a case was persisted.
    expect(JSON.stringify(failed)).not.toContain('private response')
    const progress = JSON.parse(await s.getTool.invoke(failed.inspection.arguments))
    expect(progress).toMatchObject({ caseId: failed.inspection.arguments.caseId, title: input.title, instanceId: null })
    expect(await f.store.cases.count()).toBe(initialCases + 1)
    expect(s.start).toHaveBeenCalledTimes(1) // Inspection is passive, never replay.
  })
  it('rejects competing titles for the same key even if both lookups see no case', async () => {
    const s = setup()
    const responses = await Promise.all([s.call(), s.call({ ...input, title: 'Other title' })])
    expect(responses.filter(item => item.code === 'file_request_identity_conflict')).toHaveLength(1)
    expect(responses.filter(item => item.instanceId && item.ok !== false)).toHaveLength(1)
    expect(s.start).toHaveBeenCalledTimes(1)
  })

  it('never recreates a missing initial requirement while observing an existing case', async () => {
    const s = setup(), first = await s.call()
    const path = `${caseRoot(first.caseId)}/specification-v1.md`
    f.memory.delete(path)
    const retry = await s.call()
    expect(retry).toMatchObject({ ok: false, code: 'sealed_file_missing', outcome: 'not_applied', caseId: first.caseId })
    expect(f.memory.has(path)).toBe(false)
    expect(s.start).toHaveBeenCalledTimes(1)
  })

  it('rejects an altered specification even when the caller supplies the new bytes', async () => {
    const s = setup(), first = await s.call(), changed = 'Altered'
    f.memory.set(`${caseRoot(first.caseId)}/specification-v1.md`, Buffer.from(changed))
    expect(await s.call({ ...input, requirement: changed })).toMatchObject({
      ok: false, code: 'file_request_identity_conflict', outcome: 'not_applied', caseId: first.caseId })
    expect(s.start).toHaveBeenCalledTimes(1)
  })

  it('never overwrites the instance that committed while a start response was in flight', async () => {
    const s = setup(), winner = randomUUID()
    s.start.mockImplementationOnce(async (_c, request) => {
      await f.store.cases.update(String(request.context), { instanceId: winner })
      return { instanceId: randomUUID(), runId: randomUUID(), roundId: randomUUID(), revision: 1 }
    })
    const result = await s.call()
    expect(result).toMatchObject({ ok: false, code: 'file_start_receipt_conflict', outcome: 'unknown' })
    expect(JSON.parse(await s.getTool.invoke(result.inspection.arguments)).instanceId).toBe(winner)
  })

  const revise = () => ({ caseId: f.row.id, requirement: 'Correct the failing test', expectedRevision: 1 })
  it('blocks a skipped revision when the next round is still unconfirmed', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    f.nextRound.mockRejectedValueOnce(Error('lost response'))
    await expect(f.store.revise(f.scope, revise())).rejects.toThrow()
    await expect(f.store.revise(f.scope, { ...revise(), expectedRevision: 2, requirement: 'Third version' }))
      .rejects.toMatchObject({ code: 'file_revision_pending' })
    expect((await f.store.get(f.scope, f.row.id)).revision).toBe(2)
    expect(f.memory.has(`${caseRoot(f.row.id)}/specification-v3.md`)).toBe(false)
    expect(f.nextRound).toHaveBeenCalledTimes(1)
  })

  it('observes a committed round after a lost reply without another command', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    const s = setup()
    f.nextRound.mockImplementationOnce(async () => { await f.advance(); throw Error('private gateway detail') })
    const lost = JSON.parse(await s.reviseTool.invoke(revise()))
    expect(lost).toMatchObject({ ok: false, outcome: 'unknown', code: 'file_revision_unconfirmed',
      inspection: { tool: 'file_delivery_get', arguments: { caseId: f.row.id } } })
    expect(JSON.stringify(lost)).not.toContain('private gateway detail')
    const progress = JSON.parse(await s.getTool.invoke(lost.inspection.arguments))
    expect(progress).toMatchObject({ revision: 2, requirementState: 'current', roundState: 'active' })
    const restarted = new FileDeliveryStore(f.store.cases, f.store.operations, f.capabilities, f.files)
    expect(await restarted.revise(f.scope, revise())).toMatchObject({ roundId: progress.roundId, requirementRevision: 2 })
    expect(f.nextRound).toHaveBeenCalledTimes(1)
  })
  it('gives identical simultaneous revisions the same request identity', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    const results = await Promise.all([f.store.revise(f.scope, revise()), f.store.revise(f.scope, revise())])
    expect(results.map(item => item.requirementRevision)).toEqual([2, 2])
    expect(f.nextRound.mock.calls[0]).toEqual(f.nextRound.mock.calls[1])
  })

  it('isolates concurrent cases and reuses a single native trigger per request', async () => {
    const s = setup()
    const receipts = new Map<string, { instanceId: string; runId: string; roundId: string; revision: number }>()
    s.start.mockImplementation(async (_c, request) => {
      const key = request.triggerKey
      expect(request.context).toBe(key)
      const receipt = receipts.get(key) ?? { instanceId: randomUUID(), runId: randomUUID(), roundId: randomUUID(), revision: 1 }
      receipts.set(key, receipt)
      return receipt
    })
    const other = { ...input, requestKey: 'another-request', requirement: 'Independent second package' }
    const [one, two, again, repeated] = await Promise.all([s.call(), s.call(other), s.call(), s.call(other)])
    expect(receipts.size).toBe(2)
    expect(one.instanceId).not.toBe(two.instanceId)
    expect(again.instanceId).toBe(one.instanceId)
    expect(repeated.instanceId).toBe(two.instanceId)
    for (const [result, request] of [[one, input], [two, other]] as const) {
      const saved = await f.store.get(f.scope, result.caseId)
      expect(saved.instanceId).toBe(receipts.get(saved.id)?.instanceId)
      expect((await f.files.verified(f.scope, saved.specification)).toString()).toEqual(request.requirement)
    }
  })
  it('rejects different simultaneous revisions without replacing the winning file', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    const requests = [revise(), { ...revise(), requirement: 'Conflicting revision' }]
    const results = await Promise.allSettled(requests.map(input => f.store.revise(f.scope, input)))
    const index = results.findIndex(result => result.status === 'fulfilled')
    expect(index).toBeGreaterThanOrEqual(0)
    expect(results[1 - index]).toMatchObject({ status: 'rejected', reason: { code: 'file_revision_conflict' } })
    const row = await f.store.get(f.scope, f.row.id)
    expect((await f.files.verified(f.scope, row.specification)).toString()).toBe(requests[index].requirement)
    expect(f.nextRound).toHaveBeenCalledTimes(1)
  })
  it('returns a passive lookup and the same request ID when the host has not advanced', async () => {
    const s = setup()
    f.setState('waiting', 'awaiting_new_subject')
    f.nextRound.mockRejectedValueOnce(new HttpException({ code: 'GATEWAY_TIMEOUT', internal: 'sensitive reply' }, 504))
    const failed = JSON.parse(await s.reviseTool.invoke(revise()))
    expect(failed).toMatchObject({ outcome: 'unknown', platformCode: 'GATEWAY_TIMEOUT', platformStatus: 504 })
    expect(JSON.stringify(failed)).not.toContain('sensitive reply')
    expect(JSON.parse(await s.getTool.invoke(failed.inspection.arguments))).toMatchObject({
      requirementState: 'unconfirmed', roundSequence: 1, revision: 2 })
    expect(f.nextRound).toHaveBeenCalledTimes(1)
    f.nextRound.mockImplementationOnce(() => f.advance())
    const confirmed = JSON.parse(await s.reviseTool.invoke(revise()))
    expect(confirmed.requirementRevision).toBe(2)
    expect(f.nextRound.mock.calls[0]).toEqual(f.nextRound.mock.calls[1])
  })
  it('keeps an authorization denial scoped to the original actor and stops', async () => {
    const s = setup()
    f.setState('waiting', 'awaiting_new_subject')
    f.nextRound.mockRejectedValueOnce(new HttpException('private', 403))
    const failed = JSON.parse(await s.reviseTool.invoke(revise()))
    expect(failed).toMatchObject({ platformStatus: 403, nextAction: 'report_access_denied' })
    expect(failed.inspection).toBeUndefined()
    expect(JSON.stringify(failed)).not.toContain('private')
    expect(f.nextRound).toHaveBeenCalledTimes(1)
  })

  it('checks the prior round file on recovery after saving a pending revision', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    f.nextRound.mockRejectedValueOnce(Error('unknown response'))
    await expect(f.store.revise(f.scope, revise())).rejects.toThrow('file_revision_unconfirmed')
    const previous = f.memory.get(f.row.specification.path)!
    f.memory.set(f.row.specification.path, Buffer.alloc(previous.length, 42))
    await expect(f.store.revise(f.scope, revise())).rejects.toMatchObject({ code: 'sealed_file_changed' })
    expect(f.nextRound).toHaveBeenCalledTimes(1)
    f.memory.set(f.row.specification.path, previous)
    f.nextRound.mockImplementationOnce(() => f.advance())
    expect(await f.store.revise(f.scope, revise())).toMatchObject({ requirementRevision: 2 })
  })
  it('does not hide a denied requirement write behind an existing readable file', async () => {
    f.setState('waiting', 'awaiting_new_subject')
    f.memory.set(`${caseRoot(f.row.id)}/specification-v2.md`, Buffer.from(revise().requirement))
    const api = f.capabilities.require(ProjectFilesRuntimeCapability)
    jest.spyOn(api, 'write').mockRejectedValueOnce(new HttpException('private', 403))
    const result = JSON.parse(await setup().reviseTool.invoke(revise()))
    expect(result).toMatchObject({ ok: false, platformStatus: 403, nextAction: 'report_access_denied' })
    expect((await f.store.get(f.scope, f.row.id)).revision).toBe(1)
    expect(f.nextRound).not.toHaveBeenCalled()
  })
  it('reports a lost graph response after saving the requirement without leaking transport details', async () => {
    const s = setup()
    f.setState('waiting', 'awaiting_new_subject')
    const api = f.capabilities.require(ProjectPipelinesRuntimeCapability)
    const graph = await api.graph(f.scope, f.row.instanceId)
    jest.spyOn(api, 'graph').mockResolvedValueOnce(graph).mockRejectedValueOnce(Error('private upstream'))
    const failed = JSON.parse(await s.reviseTool.invoke(revise()))
    expect(failed).toMatchObject({ ok: false, code: 'file_revision_unconfirmed', outcome: 'unknown' })
    expect(JSON.stringify(failed)).not.toContain('private upstream')
    expect((await f.store.get(f.scope, f.row.id)).revision).toBe(2)
    expect(f.nextRound).not.toHaveBeenCalled()
  })
  it('does not resume a different coordinator’s unconfirmed start', async () => {
    const s = setup()
    s.start.mockRejectedValueOnce(new HttpException('Timeout', 504))
    expect(await s.call()).toMatchObject({ outcome: 'unknown' })
    const other = { projectId: f.projectId, actor: { ...f.actor, userId: randomUUID() } }
    await expect(f.store.start(other, input.requestKey, input)).rejects.toThrow('file_request_identity_conflict')
    expect(s.start).toHaveBeenCalledTimes(1)
  })

})
