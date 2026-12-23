import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SystemMessage } from '@langchain/core/messages'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { LoopFactoryMiddleware } from '../dist/middleware.js'
import { sops } from '../dist/catalog.js'
import { HttpException } from '@nestjs/common'
import { FileDeliveryStartReadError, startFailure } from '../modules/coding-project/dist/src/file-delivery/start-errors.js'

const current = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
function fixture(projectId = current, options = {}) {
  const calls = []
  const catalog = Object.fromEntries(['projects', 'catalog', 'preflight', 'runs'].map(name =>
    [name, async (...args) => { calls.push({ name, args }); return { checked: name } }]))
  const strategy = new LoopFactoryMiddleware(catalog)
  const context = {
    tenantId: 'tenant', organizationId: 'organization', userId: 'user', projectId
  }
  const middleware = strategy.createMiddleware(options, context)
  return { calls, catalog, strategy, context, middleware, tool: name => middleware.tools.find(item => item.name === name) }
}
test('dedicated preflight hides the SOP parameter and uses the configured SOP for an empty call', async () => {
  const f = fixture(current, { fixedSopKey: 'loopfactory.package-local@1' })
  const tool = f.tool('loopfactory_preflight'), schema = zodToJsonSchema(tool.schema)
  assert.equal(schema.properties.sopKey, undefined)
  assert.equal(schema.additionalProperties, false)
  assert(!schema.required?.length)
  await tool.invoke({})
  assert.deepEqual(f.calls[0], { name: 'preflight', args: [{ actor: { tenantId: 'tenant', organizationId: 'organization', userId: 'user' },
    projectId: current }, { sopKey: 'loopfactory.package-local@1', bindingId: undefined }] })
  for (const sopKey of ['file_delivery', 'loopfactory.review-local@1', 'loopfactory.package-local@1'])
    await assert.rejects(tool.invoke({ sopKey }))
  assert.equal(f.calls.length, 1)
  await tool.invoke({ bindingId: other })
  assert.deepEqual(f.calls[1].args[1], { sopKey: 'loopfactory.package-local@1', bindingId: other })
})
test('dedicated preflight and run history accept display-only summaries without relaxing other parameters', async () => {
  const f = fixture(current, { fixedSopKey: 'loopfactory.package-local@1' })
  for (const [name, changeSummary] of [
    ['loopfactory_preflight', '检查本地软件包交接SOP的绑定与角色配置'],
    ['loopfactory_runs', '查看本项目历史流水线运行记录']
  ]) {
    const tool = f.tool(name), schema = zodToJsonSchema(tool.schema)
    assert.equal(schema.properties.changeSummary.type, 'string')
    assert.equal(schema.properties.changeSummary.maxLength, 240)
    assert(!schema.required?.includes('changeSummary'))
    assert.equal(schema.additionalProperties, false)
    assert.equal(await tool.invoke({ changeSummary }), await tool.invoke({}))
    assert.deepEqual(f.calls.at(-2), f.calls.at(-1))
    for (const extra of [{ unknown: true }, { projectId: 'invalid' }, { sopKey: 'loopfactory.package-local@1' }])
      await assert.rejects(tool.invoke({ ...extra, changeSummary }))
  }
  assert.equal(f.calls.length, 4)
})
test('general preflight exposes exact catalog choices and rejects missing or invented selections before access', async () => {
  const f = fixture(), tool = f.tool('loopfactory_preflight'), schema = zodToJsonSchema(tool.schema)
  assert.deepEqual(schema.properties.sopKey.enum, sops.map(sop => sop.key))
  assert(schema.required.includes('sopKey'))
  for (const sop of sops) assert(schema.properties.sopKey.description.includes(sop.title))
  for (const args of [{}, { changeSummary: 'Inspect' }, { sopKey: 'file_delivery' }]) await assert.rejects(tool.invoke(args))
  assert.equal(f.calls.length, 0)
  for (const sopKey of ['loopfactory.package-local@1', 'loopfactory.review-local@1']) await tool.invoke({ sopKey })
  assert.deepEqual(f.calls.map(call => call.args[1].sopKey), ['loopfactory.package-local@1', 'loopfactory.review-local@1'])
})
test('package recovery receipts can be passed directly to the published dedicated preflight contract', async () => {
  const f = fixture(current, { fixedSopKey: 'loopfactory.package-local@1' })
  const receipt = startFailure(new FileDeliveryStartReadError('binding_lookup', new HttpException('Not Found', 404)), 'same-request')
  assert.deepEqual(receipt.inspection, { tool: 'loopfactory_preflight', arguments: {} })
  await f.tool(receipt.inspection.tool).invoke(receipt.inspection.arguments)
  assert.equal(f.calls[0].args[1].sopKey, 'loopfactory.package-local@1')
})
test('invalid fixed configuration fails instead of falling back to general selection', () => {
  for (const options of [null, { fixedSopKey: 'file_delivery' }, { fixedSopKey: '' }, { unknown: true }])
    assert.throws(() => fixture(current, options))
  const f = fixture()
  assert.deepEqual(f.strategy.meta.configSchema.properties.fixedSopKey.enum, sops.map(sop => sop.key))
  assert.throws(() => f.strategy.getToolNames({ fixedSopKey: 'file_delivery' }))
})
test('one provider keeps fixed SOPs and project scopes isolated and rechecks each call', async () => {
  const f = fixture(current, { fixedSopKey: 'loopfactory.package-local@1' })
  const review = f.strategy.createMiddleware({ fixedSopKey: 'loopfactory.review-local@1' }, { ...f.context, projectId: other })
    .tools.find(tool => tool.name === 'loopfactory_preflight')
  await Promise.all([f.tool('loopfactory_preflight').invoke({}), review.invoke({})])
  assert.deepEqual(f.calls.map(call => [call.args[0].projectId, call.args[1].sopKey]).sort(), [
    [current, 'loopfactory.package-local@1'], [other, 'loopfactory.review-local@1']
  ].sort())
  f.catalog.preflight = async () => { throw Error('access_revoked') }
  await assert.rejects(f.tool('loopfactory_preflight').invoke({}), /access_revoked/)
  await assert.rejects(review.invoke({}), /access_revoked/)
})
test('current-project tools use host context without listing or guessing a different project', async () => {
  const f = fixture()
  await f.tool('loopfactory_sops').invoke({})
  await f.tool('loopfactory_preflight').invoke({ sopKey: 'loopfactory.package-local@1' })
  await f.tool('loopfactory_runs').invoke({})
  assert.deepEqual(f.calls.map(call => call.name), ['catalog', 'preflight', 'runs'])
  for (const call of f.calls) assert.deepEqual(call.args[0], {
    actor: { tenantId: 'tenant', organizationId: 'organization', userId: 'user' }, projectId: current
  })
})
test('explicit project selection still passes through the catalog authorization boundary', async () => {
  const f = fixture()
  await f.tool('loopfactory_preflight').invoke({ projectId: other, sopKey: 'loopfactory.package-local@1' })
  assert.equal(f.calls[0].args[0].projectId, other)
  const withoutProject = fixture(null)
  await assert.rejects(withoutProject.tool('loopfactory_preflight').invoke({ sopKey: 'loopfactory.package-local@1' }), /project_selection_required/)
  assert.equal(withoutProject.calls.length, 0)
})
test('context injection preserves the original system content and leaves the model in control', async () => {
  const f = fixture()
  const request = { systemMessage: new SystemMessage({ content: [{ type: 'text', text: 'original rules' }] }) }
  let forwarded
  const answer = await f.middleware.wrapModelCall(request, async value => { forwarded = value; return 'model answer' })
  assert.equal(answer, 'model answer')
  assert.equal(forwarded.systemMessage.content[0].text, 'original rules')
  assert(forwarded.systemMessage.content[1].text.includes(current))
  assert(!forwarded.systemMessage.content[1].text.includes('Stop after reporting'))
  assert(forwarded.systemMessage.content[1].text.includes('Catalog tools are read-only'))
  assert.equal(request.systemMessage.content.length, 1)
})
