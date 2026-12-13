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
  agentPipelineTemplateSchema, projectPipelineConfigurationDeclarationSchema,
  projectPipelineConfigurationFormSchema, validateProjectPipelineConfigurationForm,
  validateProjectPipelineDefinition, resolveI18nText
} from '@xpert-ai/contracts'

const context = () => ({ config: plugin.config.schema.parse({}), resolve() { throw Error('not used') } })
const sopRoot = new URL('../sops/', import.meta.url)
const sopJson = async path => JSON.parse(await readFile(new URL(path, sopRoot), 'utf8'))

test('bundled SOP is a complete portable declaration with real file-stage contracts', async () => {
  const manifest = await sopJson('plugin.json')
  const [entry] = manifest.extensions.xpertai.pipelineTemplates
  const declaration = agentPipelineTemplateSchema.parse(await sopJson(entry.path))
  const configuration = projectPipelineConfigurationDeclarationSchema.parse(await sopJson(declaration.pipeline))
  const form = projectPipelineConfigurationFormSchema.parse(await sopJson(declaration.form))
  validateProjectPipelineConfigurationForm(configuration, form)
  assert.deepEqual(validateProjectPipelineDefinition(configuration.template), [])
  assert.equal(configuration.template.key, `agent-plugin:${manifest.name}:${declaration.key}`)
  assert.equal(configuration.template.version, declaration.version)
  assert.deepEqual(configuration.template.projectTypes, declaration.projectTypes)
  const work = configuration.template.nodes.filter(node => node.kind === 'work')
  assert.deepEqual(Object.keys(declaration.stages).sort(), work.map(node => node.key).sort())
  for (const node of work) {
    const stage = declaration.stages[node.key]
    assert.equal(node.completionRef, 'platform.file-stage-completion@1')
    assert.deepEqual(node.inputBindings.requirement, { from: 'subject' })
    if (node.operationRef === 'platform.file-stage@1')
      assert.equal(node.inputBindings.previous.from, 'node_output')
    assert(stage.files.length > 0)
    assert.equal(typeof stage.instructions, 'object')
    const paths = ['en', 'zh-Hans'].map(language => resolveI18nText(stage.instructions, language))
    assert.equal(new Set(paths).size, 2, `Missing localized instructions for ${node.key}`)
    assert.equal(resolveI18nText(stage.instructions, 'fr-FR'), stage.instructions.en_US)
    for (const path of paths) {
      const instructions = await readFile(new URL(path, sopRoot), 'utf8')
      for (const file of stage.files) {
        assert(!file.includes('/'), 'Required delivery files are filenames, not instruction paths')
        assert(instructions.includes(file), `Missing delivery instructions for ${file} in ${path}`)
      }
    }
  }
  for (const path of declaration.resources) assert((await readFile(new URL(path, sopRoot))).length > 0)
})

test('PR and successful delivery are unreachable without the explicit sealed-review approval', async () => {
  const { template, binding } = await sopJson('pipeline.json')
  const declaration = await sopJson('sop.json')
  const gate = template.nodes.find(node => node.kind === 'human_gate')
  assert.equal(gate.policyRef, 'platform.file-stage-approval@1')
  assert.equal(binding.roleBindings[gate.candidateRoleKey].selectionKey, 'project-approver')
  assert.deepEqual(binding.roleBindings[gate.candidateRoleKey].approval, { projectRoles: ['owner', 'manager'] })
  const previous = gate.inputBindings.previous
  assert.equal(previous.from, 'node_output')
  assert(declaration.stages[previous.nodeKey].files.includes('approval-request.json'))
  const reachable = outcome => {
    const seen = new Set(), pending = [template.roundPolicy.entryNodeKey]
    while (pending.length) {
      const key = pending.pop()
      if (seen.has(key)) continue
      seen.add(key)
      pending.push(...template.edges.filter(edge => edge.from === key &&
        (key !== gate.key || edge.outcome === outcome)).map(edge => edge.to))
    }
    return seen
  }
  for (const outcome of [undefined, 'rework', 'cancelled']) {
    const seen = reachable(outcome)
    assert(!seen.has('create_pr'))
    assert(!seen.has('deliver_receipt'))
    assert(!seen.has('delivered'))
  }
  assert(reachable('approved').has('delivered'))
  const rework = template.nodes.find(node => node.key === 'rework')
  assert.equal(rework.disposition, 'await_new_subject')
})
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
  assert.equal(typeof manifest.description, 'string')
  assert.match(guide, /`plugin\.json`\s+description a single string/)
  assert.match(guide, /`form\.json`, extend each existing locale map/)
  assert.match(guide, /stages\.\*\.instructions/)
  assert.match(guide, /sandbox_multi_edit_file/)
  assert.match(guide, /sandbox_write_file` for new files/)
  assert.match(guide, /Leave unreferenced Markdown untouched/)
  assert.match(guide, /templates\[\]\.declaration\.stages/)
  assert.match(guide, /human_gate/)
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
  assert.equal(resolveI18nText(form.description, 'zh-Hant'), form.description.zh_Hans)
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
  assert.deepEqual(apps[0].projectTypes.map(type => type.key).sort(), ['coding', 'delivery', 'review'])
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
  for (const name of ['LoopFactoryMiddleware', 'LoopFactoryCodex', 'CodingAgentAccountService', 'FileDeliveryContribution', 'ReviewPipelineContribution', 'Contribution'])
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
        assert.equal(graph.team.version, '5')
        assert.equal(resolved.manifest.version, '5.0.0')
        const catalog = middleware.find(node => node.entity.provider === 'loopfactory-catalog')
        assert(catalog)
        assert.equal(catalog.entity.options.fixedSopKey, 'loopfactory.package-local@1')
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
