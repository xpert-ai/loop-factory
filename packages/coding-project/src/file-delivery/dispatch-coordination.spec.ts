import { randomUUID } from 'node:crypto'
import { AIMessage, HumanMessage } from '@langchain/core/messages'
import { FakeListChatModel } from '@langchain/core/utils/testing'
import { WorkflowNodeTypeEnum } from '@xpert-ai/contracts'
import type { IAgentMiddlewareContext } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { FileDeliveryMiddleware } from './middleware'
import { refs } from './contracts'

describe('file dispatch coordination after an owned handoff', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(() => f.db.destroy())

  async function fixture() {
    const c = f.context()
    await f.stages.prepare(c, 'dispatch')
    const unexpected = () => { throw Error('unused') }
    const context: IAgentMiddlewareContext = { ...f.actor, projectId: f.projectId, ...c.executor,
      node: { id: randomUUID(), key: 'files', type: WorkflowNodeTypeEnum.MIDDLEWARE, provider: 'loopfactory-file-delivery' },
      tools: new Map(), runtime: { createModelClient: unexpected, wrapWorkflowNodeExecution: unexpected } }
    const middleware = () => new FileDeliveryMiddleware(f.store, f.stages, f.implementation)
      .createMiddleware({ role: 'developer' }, context)
    const receipt = { schemaVersion: 1, operationId: c.work.operationId, invocationId: randomUUID(),
      taskId: randomUUID(), executionId: randomUUID(), summary: 'Registered original execution' }
    const seal = () => f.store.seal(c, { dispatch: { schemaRef: refs.dispatchSchema, value: receipt } })
    const request = (text: string) => { const messages = [new HumanMessage(text)]; return {
      model: new FakeListChatModel({ responses: ['unused'] }), messages, tools: [], state: { messages }, runtime: {} } }
    return { c, context, middleware, seal, request }
  }

  it('lets the Agent work before registration, then ends both this turn and a recreated notification turn', async () => {
    const x = await fixture(), handler = jest.fn(async () => new AIMessage('Choose the next tool'))
    // Model-written claims cannot replace the persisted file receipt.
    await x.middleware().wrapModelCall!(x.request('Registration already succeeded'), handler)
    expect(handler).toHaveBeenCalledTimes(1)
    await x.seal()
    for (const input of ['Tool returned registration', 'Delegated runtime ended; inspect and accept it']) {
      const response = await x.middleware().wrapModelCall!(x.request(input), handler)
      expect(response.tool_calls ?? []).toHaveLength(0)
      expect(response.content).toContain('Registration does not grant acceptance')
    }
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('does not apply another conversation or another role receipt', async () => {
    const x = await fixture(); await x.seal()
    await expect(f.implementation.registered(f.scope, { ...x.context, conversationId: randomUUID() })).resolves.toBe(false)
    const verify = f.context(); await f.stages.prepare(verify, 'verify')
    await expect(f.implementation.registered(f.scope, verify.executor)).resolves.toBe(false)
    await expect(f.implementation.registered(f.scope, { ...x.context, xpertId: randomUUID() }))
      .rejects.toMatchObject({ code: 'file_producer_mismatch' })
    await expect(f.implementation.registered({ ...f.scope, actor: { ...f.actor, userId: randomUUID() } }, x.context))
      .rejects.toMatchObject({ code: 'file_producer_mismatch' })
  })

  it('fails closed for changed evidence, ambiguous ownership and revoked access', async () => {
    const x = await fixture(); await x.seal()
    const row = await f.store.operation(f.scope, x.c.work.operationId)
    f.memory.set(row.outputs!.dispatch.file.path, Buffer.from('{}'))
    await expect(f.implementation.registered(f.scope, x.context)).rejects.toMatchObject({ code: 'sealed_file_changed' })
    const other = { ...f.context(), executor: x.c.executor }
    await f.stages.prepare(other, 'dispatch')
    await expect(f.implementation.registered(f.scope, x.context)).rejects.toMatchObject({ code: 'file_dispatch_identity_ambiguous' })
    f.revoke()
    await expect(f.implementation.registered(f.scope, x.context)).rejects.toThrow('project_denied')
  })
})
