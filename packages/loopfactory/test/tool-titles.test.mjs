import 'reflect-metadata'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { describeXpertToolProvider, DecoratedAgentMiddlewareStrategy } from '@xpert-ai/plugin-sdk'
import { LoopFactoryMiddleware } from '../dist/middleware.js'
import { localizedText } from '../dist/i18n.js'
import { CodingDeliveryMiddleware } from '../modules/coding-project/dist/src/middleware.js'
import { FileDeliveryMiddleware } from '../modules/coding-project/dist/src/file-delivery/middleware.js'
import { ReviewMiddleware } from '../modules/code-review/dist/middleware.js'
import { Tools } from '../modules/software-delivery/dist/tools.js'

const context = { projectId: '11111111-1111-4111-8111-111111111111' }
const expectedCatalog = {
  loopfactory_projects: 'tools.projects',
  loopfactory_sops: 'tools.sops',
  loopfactory_preflight: 'tools.preflight',
  loopfactory_runs: 'tools.runs',
}

test('packaged catalog tools carry matching English and Chinese titles in both SOP modes', async () => {
  const [en, zh] = await Promise.all(['en', 'zh-Hans'].map(async locale =>
    JSON.parse(await readFile(new URL(`../dist/locales/${locale}.json`, import.meta.url), 'utf8'))))
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const options of [{}, { fixedSopKey: 'loopfactory.package-local@1' }]) {
    const tools = new LoopFactoryMiddleware(undefined).createMiddleware(options, context).tools
    assert.deepEqual(tools.map(tool => tool.name).sort(), Object.keys(expectedCatalog).sort())
    for (const tool of tools) {
      const key = expectedCatalog[tool.name]
      assert.deepEqual(tool.metadata.toolName, { en_US: en[key], zh_Hans: zh[key] })
      assert.deepEqual(tool.metadata.toolName, localizedText(key))
    }
  }
})

test('read results and failures retain fixed action titles without changing their business receipts', async () => {
  const calls = [], result = { state: 'needs_verification' }, denied = new Error('project_denied')
  const catalog = { preflight: async (...args) => { calls.push(args); if (calls.length > 1) throw denied; return result } }
  const tool = new LoopFactoryMiddleware(catalog).createMiddleware(
    { fixedSopKey: 'loopfactory.package-local@1' }, context).tools.find(tool => tool.name === 'loopfactory_preflight')
  const metadata = structuredClone(tool.metadata)
  assert.deepEqual(JSON.parse(await tool.invoke({})), result)
  await assert.rejects(tool.invoke({ changeSummary: 'Check configuration' }), error => error === denied)
  assert.deepEqual(tool.metadata, metadata)
  assert.deepEqual(calls[0][1], { sopKey: 'loopfactory.package-local@1', bindingId: undefined })
  assert.deepEqual(calls[1], calls[0])
  await assert.rejects(tool.invoke({ changeSummary: 1 }))
  assert.equal(calls.length, 2)
})

test('a display summary cannot replace or enter the review draft', async () => {
  const reviews = { complete: async (_scope, _config, input) => input }
  const middleware = new ReviewMiddleware(reviews).createMiddleware({}, {
    ...context, tenantId: 'tenant', organizationId: 'org', userId: 'user', xpertId: 'reviewer'
  })
  const tool = middleware.tools.find(tool => tool.name === 'code_review_complete')
  const draft = { summary: 'Review conclusion', findings: [] }
  assert.deepEqual(JSON.parse(await tool.invoke({ ...draft, changeSummary: 'Save draft' })), draft)
  await assert.rejects(tool.invoke({ changeSummary: 'Save draft', findings: [] }))
})

test('the Agent adapter keeps the business summary and removes display text before risk assessment', async () => {
  const instance = new Tools({ assessment: async (_context, input) => input })
  const strategy = new DecoratedAgentMiddlewareStrategy(instance, describeXpertToolProvider(instance), 'delivery_reviewer')
  const middleware = await strategy.createMiddleware({}, {
    ...context, tenantId: 'tenant', organizationId: 'org', userId: 'user', runtime: {}
  })
  const tool = middleware.tools.find(tool => tool.name === 'delivery_assess')
  const input = { risk: 'routine', summary: 'Scoped change' }
  assert.deepEqual(JSON.parse(await tool.invoke({ ...input, changeSummary: 'Assess risk' })), { kind: 'assessment', ...input })
  await assert.rejects(tool.invoke({ risk: 'routine', changeSummary: 'Assess risk' }))
})

test('bundled tools expose localized titles and consistent display parameters through the actual adapter', async () => {
  const groups = [
    new LoopFactoryMiddleware(undefined).createMiddleware({}, context),
    new CodingDeliveryMiddleware().createMiddleware({}, context),
    new ReviewMiddleware().createMiddleware({}, context),
    ...['entry', 'developer', 'verifier', 'delivery'].map(role => new FileDeliveryMiddleware().createMiddleware({ role }, context)),
  ]
  const instance = new Tools(), descriptor = describeXpertToolProvider(instance)
  for (const group of descriptor.options.middlewares)
    groups.push(await new DecoratedAgentMiddlewareStrategy(instance, descriptor, group.provider).createMiddleware({}, context))
  const noArgs = new Set(['loopfactory_projects', 'code_review_context', 'code_review_workflow_context', 'delivery_get_submitter'])
  const seen = new Map()
  for (const tool of groups.flatMap(group => group.tools)) {
    const field = tool.schema.shape.changeSummary
    if (noArgs.has(tool.name)) {
      assert.equal(field, undefined, tool.name)
      assert(!tool.schema.safeParse({ changeSummary: 'Read' }).success, tool.name)
    } else {
      assert(field?.isOptional(), tool.name)
      assert.equal(field.parse('  Read  '), 'Read', tool.name)
      assert.equal(field.parse('x'.repeat(240)).length, 240, tool.name)
      for (const value of ['x'.repeat(241), 42, null]) assert(!field.safeParse(value).success, tool.name)
    }
    if (seen.has(tool.name)) assert.deepEqual(tool.metadata?.toolName, seen.get(tool.name))
    seen.set(tool.name, tool.metadata?.toolName)
    for (const locale of ['en_US', 'zh_Hans']) {
      const title = tool.metadata?.toolName?.[locale]
      assert.equal(typeof title, 'string', `${tool.name}: missing ${locale}`)
      assert(title.trim() && title !== tool.name, `${tool.name}: expected a localized action title`)
    }
  }
  assert.equal(seen.size, 37)
})
