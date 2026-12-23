import { randomUUID } from 'node:crypto'
import { projectPipelineConfigurationSchema, type ProjectPipelineSavedConfiguration } from '@xpert-ai/contracts'
import {
  ProjectPipelineCatalogRuntimeCapability,
  ProjectPipelineCommandsRuntimeCapability,
  type ProjectPipelineCommandsApi
} from '@xpert-ai/plugin-sdk'
import { deliveryFixture } from './delivery.fixture'
import { CodingDeliveryService } from './delivery.service'
import { configuration, currentInstanceConfiguration } from './pipeline'
import { CodingDelivery } from './entities'

describe.each(['cli', 'current-instance'] as const)('Coding delivery startup: %s', (deployment) => {
  let f: Awaited<ReturnType<typeof deliveryFixture>>
  beforeEach(async () => {
    f = await deliveryFixture(deployment)
  })
  afterEach(async () => {
    await f.db.destroy()
  })

  it('starts with a valid complete executor configuration and reuses the persisted instance on replay', async () => {
    const template = deployment === 'current-instance' ? currentInstanceConfiguration : configuration
    const original = JSON.stringify(template)
    const saved: ProjectPipelineSavedConfiguration[] = []
    const instanceId = randomUUID(),
      bindingId = randomUUID()
    const configure = jest.fn(async () => {
      throw new Error('Delivery cannot appoint the current Assistant')
    })
    const appointmentId = randomUUID()
    const start = jest.fn<
      ReturnType<ProjectPipelineCommandsApi['start']>,
      Parameters<ProjectPipelineCommandsApi['start']>
    >(async () => ({ instanceId, runId: randomUUID(), roundId: randomUUID(), revision: 1 }))
    f.capabilities.register(ProjectPipelineCommandsRuntimeCapability, {
      ...f.capabilities.require(ProjectPipelineCommandsRuntimeCapability),
      configure,
      start
    })
    const unexpectedCatalogOperation = async () => {
      throw new Error('Unexpected catalog operation')
    }
    const bindings = jest.fn(async () => ({ items: saved, next: null }))
    const list = jest.fn(unexpectedCatalogOperation)
    f.capabilities.register(ProjectPipelineCatalogRuntimeCapability, {
      bindings,
      list,
      binding: unexpectedCatalogOperation,
      configure: unexpectedCatalogOperation
    })
    const service = new CodingDeliveryService(f.store, f.evidence),
      conversationId = randomUUID()
    const input = { mode: 'release' as const, title: 'Start delivery', requirement: 'Deliver the requested plugin' }
    await expect(service.start(f.context, conversationId, f.context.executor.xpertId, input)).rejects.toThrow()
    expect(configure).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    saved.push({
      id: bindingId,
      revision: 1,
      createdAt: new Date().toISOString(),
      configuration: projectPipelineConfigurationSchema.parse({
        ...template,
        binding: {
          ...template.binding,
          executorBindings: {
            ...template.binding.executorBindings,
            coordinator: {
              kind: 'assistant', roleKey: 'coordinator', selectionKey: f.context.executor.xpertId, appointmentId
            }
          },
          limits: {
            ...template.binding.limits,
            nativeModelBudget: { maxCalls: 300, maxTokens: 25000000, reservationTokens: 10000 }
          }
        }
      })
    })
    if (deployment === 'current-instance') {
      await expect(service.start(f.context, conversationId, f.context.executor.xpertId, input))
        .rejects.toMatchObject({ response: { code: 'CODING_USE_XPERT_PLUGIN_DEVELOPMENT' } })
      expect(start).not.toHaveBeenCalled()
      return
    }
    const result = await service.start(f.context, conversationId, f.context.executor.xpertId, input)

    expect(result).toMatchObject({ instanceId, reused: false })
    expect(saved).toHaveLength(1)
    expect(saved[0].configuration.binding.limits?.nativeModelBudget?.maxTokens).toBe(25000000)
    const executors = saved[0].configuration.binding.executorBindings
    expect(executors?.coordinator).toEqual({
      kind: 'assistant',
      roleKey: 'coordinator',
      selectionKey: f.context.executor.xpertId,
      appointmentId
    })
    expect(executors).not.toHaveProperty('installer')
    expect(start).toHaveBeenCalledWith(f.context, {
      bindingId,
      context: result.deliveryId,
      triggerKey: result.deliveryId,
      title: input.title
    })
    expect((await f.db.getRepository(CodingDelivery).findOneByOrFail({ id: result.deliveryId })).instanceId).toBe(
      instanceId
    )
    expect(await service.start(f.context, conversationId, f.context.executor.xpertId, input)).toMatchObject({
      deliveryId: result.deliveryId,
      instanceId,
      reused: true,
      nextAction: 'finish_coordination_turn'
    })
    expect(configure).not.toHaveBeenCalled()
    expect(start).toHaveBeenCalledTimes(1)
    expect(bindings).toHaveBeenCalledTimes(2)
    expect(list).not.toHaveBeenCalled()
    // A new delivery in the same Project reuses its saved binding, including the chosen ceiling.
    await service.start(f.context, randomUUID(), f.context.executor.xpertId, { ...input, title: 'Next delivery' })
    expect(configure).not.toHaveBeenCalled()
    expect(list).not.toHaveBeenCalled()
    expect(bindings).toHaveBeenCalledTimes(3)
    expect(saved[0].configuration.binding.limits?.nativeModelBudget?.maxTokens).toBe(25000000)
    expect(JSON.stringify(template)).toBe(original)
  })
})
