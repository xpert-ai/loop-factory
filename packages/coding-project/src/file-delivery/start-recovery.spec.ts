import { randomUUID } from 'node:crypto'
import { HttpException, Logger } from '@nestjs/common'
import { WorkflowNodeTypeEnum, type TMessageContentResourceCard } from '@xpert-ai/contracts'
import { ProjectAccessRuntimeCapability, ProjectPipelineCatalogRuntimeCapability, ProjectPipelineCommandsRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { fileConfiguration } from './pipeline'
import { FileDeliveryMiddleware } from './middleware'

describe('entry start discovery and recovery receipts', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(async () => { await f.db.destroy() })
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
    return { binding, list, lookup, start, startTool, getTool,
      call: async (args = input) => JSON.parse(await startTool.invoke(args)) }
  }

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
})
