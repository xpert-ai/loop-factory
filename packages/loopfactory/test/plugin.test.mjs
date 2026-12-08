import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getMetadataArgsStorage } from 'typeorm'
import plugin from '../dist/index.js'
import { entities, moduleContext } from '../dist/modules.js'

const context = () => ({ config: plugin.config.schema.parse({}), resolve() { throw Error('not used') } })
test('single root declares all entities and providers for host ownership/preflight', () => {
  const root = plugin.register(context())
  assert.equal(plugin.meta.name, '@xpert-ai/plugin-loopfactory')
  assert.equal(plugin.meta.artifactNamespace, 'loopfactory')
  const apps = plugin.meta.targetAppMeta.xpert.marketplace.contents.filter(item => item.type === 'app')
  assert.equal(apps.length, 1)
  assert.equal(apps[0].name, 'loopfactory')
  assert.deepEqual(apps[0].projectTypes.map(type => type.key).sort(), ['coding', 'delivery', 'review'])
  assert.equal(entities.length, 25)
  const names = entities.map(entity => getMetadataArgsStorage().tables.find(table => table.target === entity)?.name)
  assert(names.every(name => name.startsWith('plugin_loopfactory_')))
  assert.equal(new Set(names).size, names.length)
  const classes = root.providers.filter(provider => typeof provider === 'function')
  for (const name of ['LoopFactoryCodex', 'CodingAgentAccountService', 'FileDeliveryContribution', 'ReviewPipelineContribution', 'Contribution'])
    assert(classes.some(provider => provider.name === name), `Root declaration missing ${name}`)
  assert.equal(new Set(classes).size, classes.length)
  assert(root.controllers.some(controller => controller.name === 'GitHubWebhook'))
  assert.deepEqual(plugin.permissions, [{ type: 'integration', service: 'github', operations: ['read'] }])
})
test('one template catalog resolves every SOP in both locales without old plugin dependencies', async () => {
  const ctx = context(), templates = await plugin.templates.listTemplates(ctx)
  assert(templates.length > 10)
  assert.equal(new Set(templates.map(item => item.key)).size, templates.length)
  for (const item of templates) {
    for (const locale of ['en_US', 'zh_Hans']) {
      const resolved = await plugin.templates.resolveTemplate(ctx, item.key, locale)
      assert.equal(resolved.key, item.key)
      const graph = JSON.parse(resolved.dslContent)
      assert(graph.nodes.length > 0)
      if (graph.team.options?.workspaceScope?.projectType)
        assert.equal(graph.team.options.workspaceScope.projectType.applicationKey, '@xpert-ai/plugin-loopfactory:loopfactory')
      for (const name of [...(resolved.dependencies?.plugins ?? []), ...(resolved.targetAppMeta?.xpert?.requiredPlugins ?? [])])
        assert.equal(name, plugin.meta.name)
    }
  }
  await assert.rejects(plugin.templates.resolveTemplate(ctx, 'missing'), /Unknown LoopFactory template/)
})
test('module configuration remains live, scoped, strict and independent of host initialization timing', async () => {
  const ctx = context()
  let config = ctx.config
  ctx.readConfig = async () => config
  const runtime = moduleContext(ctx, 'runtimes'), review = moduleContext(ctx, 'codeReview')
  config = plugin.config.schema.parse({ runtimes: { enabled: true, model: 'changed' } })
  assert.equal((await runtime.readConfig()).model, 'changed')
  assert.deepEqual(await review.readConfig(), {})
  ctx.app = { live: true }
  assert.equal(runtime.app, ctx.app)
  assert.throws(() => plugin.config.schema.parse({ runtimes: { authentication: 'codex_account' } }))
  assert.throws(() => plugin.config.schema.parse({ codeReview: { githubApp: {} } }))
  assert.throws(() => plugin.config.schema.parse({ softwareDelivery: { targets: [] } }))
  ctx.readConfig = async () => { throw Error('revoked') }
  await assert.rejects(runtime.readConfig(), /revoked/)
})
