import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { parse as parseYaml } from 'yaml'
import { getMetadataArgsStorage } from 'typeorm'
import { MODULE_METADATA } from '@nestjs/common/constants.js'
import plugin from '../dist/index.js'
import { entities, moduleContext } from '../dist/modules.js'
import {
  agentPipelineTemplateSchema, projectPipelineConfigurationFormSchema,
  validateProjectPipelineDefinition, resolveI18nText
} from '@xpert-ai/contracts'

const context = () => ({ config: plugin.config.schema.parse({}), resolve() { throw Error('not used') } })
const sopRoot = new URL('../sops/', import.meta.url)
const sopJson = async path => JSON.parse(await readFile(new URL(path, sopRoot), 'utf8'))

test('installable bundle declares the skills required by its templates', async () => {
  const bundle = JSON.parse(await readFile(new URL('../plugin.json', import.meta.url), 'utf8'))
  assert.equal(bundle.name, plugin.meta.name)
  assert.equal(bundle.version, plugin.meta.version)
  const skillRoot = new URL(bundle.skills + '/', new URL('../', import.meta.url))
  const templates = await plugin.templates.listTemplates(context())
  for (const template of templates) {
    const resolved = await plugin.templates.resolveTemplate(context(), template.key)
    for (const skill of resolved.dependencies?.skills ?? []) {
      assert.equal(skill.pluginName, plugin.meta.name)
      assert((await readFile(new URL(skill.componentKey + '/SKILL.md', skillRoot), 'utf8')).length > 0)
    }
  }
})
test('coordinating Assistant can discover and load its bundled SOP authoring Skill', async () => {
  const resolved = await plugin.templates.resolveTemplate(context(), 'loopfactory-assistant')
  const graph = JSON.parse(resolved.dslContent)
  const dependency = resolved.dependencies.skills.find(skill => skill.componentKey === 'sop-authoring')
  assert.equal(dependency.pluginName, plugin.meta.name)
  assert.equal(dependency.targetAgentKey, graph.team.agent.key)
  const loader = graph.nodes.find(node => node.entity.provider === 'skillsMiddleware')
  assert(loader.entity.options.autoDiscovery.enabled)
  assert(graph.nodes.find(node => node.key === dependency.targetAgentKey).entity.options.middlewares.order.includes(loader.key))
  assert(graph.connections.some(edge => edge.from === dependency.targetAgentKey && edge.to === loader.key && edge.required))
  const bundle = JSON.parse(await readFile(new URL('../plugin.json', import.meta.url), 'utf8'))
  const document = await readFile(new URL(`../${bundle.skills}/${dependency.componentKey}/SKILL.md`, import.meta.url), 'utf8')
  const frontmatter = document.match(/^---\n([\s\S]*?)\n---\n/)
  assert(frontmatter, 'Skill discovery requires YAML frontmatter')
  const metadata = parseYaml(frontmatter[1])
  assert.equal(metadata.name, dependency.componentKey)
  assert(metadata.description.length > 0)
  const fragment = JSON.parse(document.match(/```json\n([\s\S]*?)\n```/)[1])
  const { template, binding } = await sopJson('pipeline.json')
  const source = template.nodes.find(node => node.kind === 'work')
  const successor = template.nodes.find(node => node.kind === 'work' && node.operationRef === 'platform.file-stage@1')
  successor.inputBindings = fragment.inputBindings
  successor.inputBindings.previous.nodeKey = source.key
  assert.deepEqual(validateProjectPipelineDefinition(template), [])
  assert(binding.executorBindings[successor.executorSlot])
})
test('SOP authoring distinguishes localized declarations from the manifest and form', async () => {
  const guide = await readFile(new URL('../skills/sop-authoring/SKILL.md', import.meta.url), 'utf8')
  const manifest = await sopJson('plugin.json')
  const sop = await sopJson('sop.json')
  const form = await sopJson('form.json')
  const { binding } = await sopJson('pipeline.json')
  assert.equal(typeof manifest.description, 'string')
  assert.match(guide, /`plugin\.json`\s+description a single string/)
  assert.match(guide, /`form\.json`, extend each existing locale map/)
  assert.match(guide, /stages\.\*\.instructions/)
  assert.match(guide, /sandbox_multi_edit_file/)
  assert.match(guide, /sandbox_write_file` for new files/)
  assert.match(guide, /Leave unreferenced Markdown untouched/)
  assert.match(guide, /templates\[\]\.declaration\.stages/)
  assert.match(guide, /human_gate/)
  const slotExample = guide.match(/`("verifier":\{[^`]+\})`/)?.[1]
  assert(slotExample)
  assert.deepEqual(JSON.parse(`{${slotExample}}`).verifier, binding.executorBindings.verifier)
  const checklist = [...guide.matchAll(/^\| (\w+) \| (stages\/[^ ]+) \| ([^, ]+), ([^ ]+) \|$/gm)]
  assert.deepEqual(checklist.map(([, key]) => key).sort(), Object.keys(sop.stages).sort())
  for (const [, key, original, english, traditional] of checklist) {
    assert.equal(original, sop.stages[key].instructions.zh_Hans)
    assert.equal(english, sop.stages[key].instructions.en_US)
    assert.equal(traditional, original.replace('stages/', 'stages/zh_Hant/'))
  }
  const title = { ...sop.title, zh_Hant: '需求到 PR' }
  const stages = structuredClone(sop.stages)
  const example = guide.match(/```yaml\ninstructions:\n[\s\S]*?\n```/)
  assert(example)
  const { instructions } = parseYaml(example[0].split('\n').slice(1, -1).join('\n'))
  assert.equal(instructions.zh_Hans, stages.review_code.instructions.zh_Hans)
  assert.equal(new Set(Object.values(instructions)).size, 3)
  stages.review_code.instructions = instructions
  const parsed = agentPipelineTemplateSchema.parse({ ...sop, title, stages })
  assert.deepEqual(parsed.title, title)
  assert.equal(resolveI18nText(parsed.stages.review_code.instructions, 'zh-Hant'), 'stages/zh_Hant/review.md')
  assert(projectPipelineConfigurationFormSchema.safeParse(form).success)
  const { en_US, zh_Hans } = form.description
  assert.equal(resolveI18nText({ en_US, zh_Hans }, 'zh-Hant'), zh_Hans)
  assert.equal(resolveI18nText(form.description, 'zh-Hant'), form.description.zh_Hant)
  const trilingual = projectPipelineConfigurationFormSchema.parse({
    ...form, description: { ...form.description, zh_Hant: '授權' }
  })
  assert.equal(resolveI18nText(trilingual.description, 'zh-Hant'), '授權')
})
test('single root declares all entities and providers for host ownership/preflight', () => {
  const root = plugin.register(context())
  assert.equal(plugin.meta.name, '@xpert-ai/plugin-loopfactory')
  assert.equal(plugin.meta.artifactNamespace, 'loopfactory')
  const apps = plugin.meta.targetAppMeta.xpert.marketplace.contents.filter(item => item.type === 'app')
  assert.equal(apps.length, 1)
  assert.equal(apps[0].name, 'loopfactory')
  assert.deepEqual(apps[0].appConfig.assistantSuite.roles, [])
  assert.deepEqual(apps[0].appConfig.assistantSuite.coordinatorRoleKeys, [])
  assert.equal(apps[0].appConfig.assistantSuite.standaloneAssistants.length, 14)
  assert.deepEqual(apps[0].projectTypes.map(type => type.key).sort(), ['coding'])
  assert.deepEqual([...new Set(apps[0].projectPipelines.entrypoints.map(entry => entry.projectTypeKey))], ['coding'])
  const coding = apps[0].projectTypes.find(type => type.key === 'coding')
  assert.equal(coding.configuration.providerKey, 'software_delivery.configuration')
  assert.equal(coding.configuration.schema.properties.deliveryMode, undefined)
  for (const name of ['serviceLifecycle', 'deliveryRepository', 'deliveryBranch', 'deliveryEnvironment'])
    assert.ok(coding.configuration.schema.properties[name], name)
  assert.equal(entities.length, 25)
  const names = entities.map(entity => getMetadataArgsStorage().tables.find(table => table.target === entity)?.name)
  assert(names.every(name => name.startsWith('plugin_loopfactory_')))
  assert.equal(new Set(names).size, names.length)
  // Named PostgreSQL indexes are schema-wide: a fresh install must coexist with unrelated retained tables.
  const storage = getMetadataArgsStorage()
  const namedObjects = [...storage.indices, ...storage.uniques].filter(item => entities.includes(item.target) && item.name).map(item => item.name)
  assert(namedObjects.every(name => name.startsWith('plugin_loopfactory_') && Buffer.byteLength(name) <= 63))
  assert.equal(new Set(namedObjects).size, namedObjects.length)
  const classes = [...root.providers, ...(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, root.module) ?? [])]
    .filter(provider => typeof provider === 'function')
  for (const name of ['LoopFactoryMiddleware', 'LoopFactoryCodex', 'LoopFactoryClaude', 'ClaudeFileContribution', 'CodingAgentAccountService', 'FileDeliveryContribution', 'ReviewPipelineContribution', 'Contribution'])
    assert(classes.some(provider => provider.name === name), `Root declaration missing ${name}`)
  assert.equal(new Set(classes).size, classes.length)
  assert(root.controllers.some(controller => controller.name === 'GitHubWebhook'))
  assert.deepEqual(plugin.permissions, [{ type: 'integration', service: 'github', operations: ['read'] }])
})
test('one template catalog resolves every SOP in both locales without old plugin dependencies', async () => {
  const ctx = context(), templates = await plugin.templates.listTemplates(ctx)
  const suite = plugin.meta.targetAppMeta.xpert.marketplace.contents.find(item => item.type === 'app').appConfig.assistantSuite
  for (const member of suite.standaloneAssistants) {
    const resolved = await plugin.templates.resolveTemplate(ctx, member.templateKey)
    assert.equal(JSON.parse(resolved.dslContent).team.agent.key, member.primaryAgentKey)
    assert(!member.externalRoleKeys?.length)
  }
  assert(templates.length > 10)
  assert.equal(new Set(templates.map(item => item.key)).size, templates.length)
  for (const item of templates) {
    for (const locale of ['en_US', 'zh_Hans']) {
      const resolved = await plugin.templates.resolveTemplate(ctx, item.key, locale)
      assert.equal(resolved.key, item.key)
      const graph = JSON.parse(resolved.dslContent)
      assert(graph.nodes.length > 0)
      assert.notEqual(graph.team.features?.sandbox?.provider, 'docker-sandbox')
      const middleware = graph.nodes.filter(node => node.type === 'workflow' && node.entity.type === 'middleware')
      if (item.key === 'loopfactory-package-entry') {
        assert.equal(graph.team.version, '7')
        assert.equal(resolved.manifest.version, '7.0.0')
        const tasks = middleware.find(node => node.entity.provider === 'project-tasks')
        assert.deepEqual(tasks.entity.options.tools, [
          'project_get_pipeline', 'project_present_pipeline_results', 'project_list_tasks',
          'project_get_task', 'project_read_task_result', 'project_list_task_runtimes'
        ])
        const catalog = middleware.find(node => node.entity.provider === 'loopfactory-catalog')
        assert(catalog)
        assert.deepEqual(catalog.entity.options, {})
        assert(graph.connections.some(edge => edge.from === graph.team.agent.key && edge.to === catalog.key && edge.required))
      }
      assert(!middleware.some(node => node.entity.provider === 'ProComputer'))
      assert(!graph.nodes.some(node => typeof node.entity.prompt === 'string' && node.entity.prompt.includes('codex-computer')))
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

test('package scenarios resolve an exact native target and suggest seven restricted roles without managing PR tools', () => {
  const app = plugin.meta.targetAppMeta.xpert.marketplace.contents.find(item => item.type === 'app')
  const { scenarios, entrypoints } = app.projectPipelines
  assert.deepEqual(scenarios[0].targets, [{ contributionKey: 'loopfactory-files', templateRef: 'loopfactory.package-local@1.1.0' }])
  assert.deepEqual(entrypoints.find(item => item.assistant.primary).sopKeys, scenarios.map(s => s.sopKey))
  for (const scenario of scenarios) {
    assert.ok(entrypoints.some(e => e.assistant.memberKey === scenario.launchAssistant.memberKey && e.sopKeys.includes(scenario.sopKey)))
  }
  assert.equal(scenarios.find(item => item.sopKey === 'loopfactory.xpert-plugin@1').targets.length, 1)
  const coordinator = app.appRoles.find(item => item.key === 'coordinator')
  assert.deepEqual(coordinator.requiredFeatures, ['coding_project.delivery'])
  assert.deepEqual(coordinator.access, { tools: [], views: [] })
  assert.equal(app.appRoles.length, 10)
  for (const role of app.appRoles.filter(item => item.access.tools.length)) {
    const grants = role.access.tools
    assert.ok(grants.length && grants.every(tool => ['loopfactory-package-review', 'loopfactory-package-files'].includes(tool.provider)))
    assert.ok(!grants.some(tool => tool.toolName.includes('workflow') || tool.toolName === 'code_review_request'))
    assert.equal(grants.some(tool => tool.toolName === 'code_review_candidates'), role.key === 'review-verifier')
    assert.deepEqual(role.access.views, [])
  }
})

test('every offered SOP has a launch assistant, an editable native template and unambiguous role suggestions', async () => {
  const ctx = context()
  const app = plugin.meta.targetAppMeta.xpert.marketplace.contents.find(item => item.type === 'app')
  const members = app.appConfig.assistantSuite.standaloneAssistants
  const suggestions = new Map()
  for (const member of members) {
    const template = await plugin.templates.resolveTemplate(ctx, member.templateKey)
    const { team } = JSON.parse(template.dslContent)
    for (const role of team.options?.suggestedAppRoles ?? []) {
      assert.equal(role.appName, app.name)
      assert.equal(role.pluginName, plugin.meta.name)
      assert.ok(app.appRoles.some(item => item.key === role.roleKey))
      assert.equal(suggestions.has(role.roleKey), false)
      suggestions.set(role.roleKey, member.key)
    }
  }
  const root = plugin.register(ctx)
  const providers = [...root.providers, ...(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, root.module) ?? [])]
  const contributions = providers.filter(item => ['CodingPipelineContribution', 'FileDeliveryContribution',
    'ReviewPipelineContribution', 'Contribution'].includes(item.name)).map(Type => new Type())
  const { scenarios, entrypoints } = app.projectPipelines
  assert.equal(scenarios.length, 5)
  assert.equal(scenarios.flatMap(item => item.targets).length, 6)
  assert.equal(new Set(entrypoints.map(item => item.assistant.memberKey)).size, entrypoints.length)
  for (const scenario of scenarios) {
    const entry = scenario.launchAssistant.memberKey
    assert.ok(members.some(member => member.key === entry))
    for (const { templateRef, contributionKey } of scenario.targets) {
      const provider = contributions.find(item => item.key === contributionKey)
      const configuration = provider.configurations.find(item => item.binding.templateRef === templateRef)
      const form = provider.forms.find(item => item.templateRef === templateRef)
      assert.equal(configuration.template.executionAuthority, 'platform')
      assert.equal(form.runtimeSlots?.length ?? 0, 0)
      for (const { slot } of form.assistantSlots) {
        const role = configuration.binding.executorBindings[slot].roleKey
        assert.ok(suggestions.has(role), templateRef + ' ' + slot)
        if (contributionKey === 'code-review') assert.equal(suggestions.get(role), 'review-' + slot)
        if (contributionKey === 'software_delivery') assert.equal(suggestions.get(role), 'software-' + slot)
        if (contributionKey === 'coding_project') assert.equal(suggestions.get(role), entry)
      }
    }
  }
})
