import 'reflect-metadata'
import { installedTemplate } from './catalog-fixture.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineCatalogRuntimeCapability, ProjectPipelinesRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { LoopFactoryCatalog, projectSops, sops } from '../dist/catalog.js'
import { graph, template } from '../dist/template.js'

const item = (ref, source = { contributionKey: 'code-review', parameters: {} }) => ({
  contributionKey: source.contributionKey,
  configuration: {
    binding: { templateRef: ref, parameters: source.parameters },
    template: { title: 'Code Review', version: '1.0.0' }
  },
  form: { templateRef: ref, assistantSlots: [], parameters: [] }
})
const catalog = (items, canManage = true) => ({ items, canManage, assistants: [] })

test('maps exact persisted refs and does not infer availability from a title or legacy flow', () => {
  const result = projectSops(catalog([item('code-review.pull-request@1.1.0'), item('unknown.review@1.0.0'), item('coding_project.local@1.0.0', { contributionKey: 'coding_project' })]))
  const review = result.find(s => s.key === 'loopfactory.review-pr@1')
  assert.equal(review.templates.length, 1)
  assert.equal(review.availability, 'in-project-catalog')
  assert.equal(review.readiness, 'not-verified')
  const standard = result.find(s => s.key === 'loopfactory.feature-pr@1')
  assert.equal(standard.status, 'declarative-template')
  assert.equal(standard.canConfigure, false)
  assert.deepEqual(standard.templates, [])
})
test('only exposes the current standard templates and excludes stale declarations and custom copies', () => {
  const prefix = 'agent-plugin:loopfactory-standard-sops:'
  const feature = [prefix + 'feature-pr@1.1.1']
  const bugfix = [prefix + 'bugfix@1.0.1']
  const design = [prefix + 'design@1.0.1']
  const frontend = [prefix + 'frontend@1.0.1']
  const release = [prefix + 'release@1.0.1']
  const results = projectSops(catalog([
    ...[...feature, ...bugfix, ...design, ...frontend, ...release].map(ref => item(ref, installedTemplate(ref.split(':')[2].split('@')[0]))),
    ...['feature-pr@1.0.0', 'feature-pr@1.1.0', 'bugfix@1.0.0', 'design@1.0.0', 'frontend@1.0.0', 'release@1.0.0'].map(ref => item(prefix + ref)),
    item('agent-plugin:my-feature-pr:feature-pr@1.0.0'), item('agent-plugin:team:bugfix@1.0.0'),
    item(prefix + 'bugfix@9.0.0'), item('agent-plugin:team:design@1.0.0'), item(prefix + 'design@2.0.0'),
    item('agent-plugin:team:frontend@1.0.0'), item(prefix + 'frontend@2.0.0'),
    item('agent-plugin:team:release@1.0.0'), item(prefix + 'release@2.0.0')
  ]))
  for (const [key, expected] of [['feature-pr', feature], ['bugfix', bugfix], ['design', design], ['frontend', frontend], ['release', release]]) {
    const result = results.find(s => s.key === `loopfactory.${key}@1`)
    assert.deepEqual(result.templates.map(template => template.templateRef), expected)
    assert.equal(result.canConfigure, true)
    assert.equal(result.readiness, 'not-verified')
    assert.equal(result.status, 'declarative-template')
  }
})
test('missing configuration, management or command permission cannot imply readiness', () => {
  assert.equal(projectSops(catalog([]))[0].availability, 'not-in-project-catalog')
  assert.equal(projectSops(catalog([item('code-review.pull-request@1.1.0')], false))[0].canConfigure, false)
  assert.equal(projectSops({ ...catalog([item('code-review.pull-request@1.1.0')]), commandCapability: { allowed: false, reason: 'PIPELINE_SCOPED_DELEGATION_UNAVAILABLE' } })[0].canConfigure, false)
})
test('uses current authorized project and protocol without caching revocable access', async () => {
  const registry = new DefaultRuntimeCapabilityRegistry()
  const actor = { tenantId: 'tenant', organizationId: 'organization', userId: 'user' }
  const context = { actor, projectId: 'project' }
  let readable = true, reads = 0
  registry.register(ProjectAccessRuntimeCapability, { async listReadable(input) {
    assert.deepEqual(input.actor, actor); assert.deepEqual(input.projectIds, ['project'])
    return readable ? [{ projectId: 'project', role: 'owner', canManage: true, archived: false }] : []
  } })
  registry.register(ProjectPipelineCatalogRuntimeCapability, { async list(scope, request) {
    assert.deepEqual(scope, context); assert.equal(request.protocol, 3); reads++; return catalog([])
  } })
  registry.register(ProjectPipelinesRuntimeCapability, { async list(scope, request) {
    assert.deepEqual(scope, context); assert.deepEqual(request, { after: 'cursor', limit: 20 }); reads++
    return { items: [], next: null }
  } })
  const service = new LoopFactoryCatalog(registry)
  assert.equal((await service.catalog(context)).scope, 'current-project')
  await service.runs(context, 'cursor')
  readable = false
  await assert.rejects(service.catalog(context), /not readable/)
  await assert.rejects(service.runs(context), /not readable/)
  assert.equal(reads, 2)
})
test('does not turn a host capability error into an empty successful catalog', async () => {
  const registry = new DefaultRuntimeCapabilityRegistry()
  registry.register(ProjectAccessRuntimeCapability, { async listReadable() { return [{ projectId: 'p' }] } })
  registry.register(ProjectPipelineCatalogRuntimeCapability, { async list() { throw new Error('host unavailable') } })
  await assert.rejects(new LoopFactoryCatalog(registry).catalog({ projectId: 'p', actor: {} }), /host unavailable/)
})
test('coordinating entry composes platform authoring and execution without a second scheduler', () => {
  assert.deepEqual(JSON.parse(template.dslContent), graph)
  assert.equal(graph.team.name, template.key)
  assert.equal(graph.team.title, template.title.zh_Hans)
  assert.deepEqual(graph.team.features.opener.questions, template.startPrompts)
  const nodes = graph.nodes.filter(n => n.type === 'workflow')
  assert.deepEqual(nodes.map(n => n.entity.provider), ['ContextCompressionMiddleware', 'todoListMiddleware', 'loopfactory-catalog', 'loopfactory_runtimes-account-management', 'SandboxFile', 'pipeline-authoring', 'project-tasks', 'skillsMiddleware'])
  for (const node of nodes) {
    assert.equal(node.entity.required, true)
    assert(graph.connections.some(c => c.from === graph.team.agent.key && c.to === node.key && c.required))
  }
  assert.equal(graph.team.features.sandbox.enabled, true)
  assert.equal(template.manifest.version, '12.0.0')
  assert.equal(graph.team.version, template.manifest.version.split('.')[0])
  assert.equal(graph.team.agentConfig.recursionLimit, 512)
  const taskTools = nodes.find(n => n.entity.provider === 'project-tasks').entity.options.tools
  assert(taskTools.includes('project_start_pipeline'))
  assert(taskTools.includes('project_get_pipeline'))
  for (const name of ['project_create_tasks', 'project_dispatch_task', 'project_decide_task', 'project_control_task_execution']) assert(!taskTools.includes(name))
  const agent = graph.nodes.find(node => node.type === 'agent').entity
  assert(agent.prompt.includes('formal task acceptance'))
  assert(agent.prompt.includes('original publication request'))
  assert(!agent.prompt.includes('this entry is read-only'))
})

test('retired review and delivery references never match the coding catalog', () => {
  const results = projectSops(catalog([
    item('code-review.pull-request@1.0.0'), item('code-review.pull-request-light@1.0.0'),
    item('code-review.local-git@1.0.0'), item('software_delivery.delivery@1.1.0', { contributionKey: 'software_delivery' })
  ]))
  assert(results.every(sop => sop.templates.length === 0))
})

test('template names alone do not select a native contributor or an installed component', () => {
  const [release] = sops.find(sop => sop.key === 'loopfactory.release@1').refs
  const results = projectSops(catalog([
    item('software_delivery.delivery@1.2.0'),
    item('code-review.local-git@1.1.0'),
    item('code-review.local-git@1.1.0', { contributionKey: 'other' }),
    item('code-review.pull-request@1.1.0', { contributionKey: 'other' }),
    item(release), item(release, installedTemplate('frontend')),
    item(release, { ...installedTemplate('release'), contributionKey: 'other' })
  ]))
  assert(results.every(sop => sop.templates.length === 0))
})
