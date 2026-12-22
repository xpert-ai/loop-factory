import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { configureProjectPipelineFromForm, type ProjectPipelineSavedConfiguration } from '@xpert-ai/contracts'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineCatalogRuntimeCapability, ProjectPipelineCommandsRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { ReviewPipelineCatalog } from '../src/pipeline/catalog.js'
import { ReviewPipelineContribution } from '../src/pipeline/configuration.js'
import { reviewPipelineConfigureSchema, reviewPipelineSetupSchema } from '../src/pipeline/setup-contract.js'
import type { Scope } from '../src/domain.js'

function fixture(projectTypeKey = 'coding') {
  const capabilities = new DefaultRuntimeCapabilityRegistry(), contribution = new ReviewPipelineContribution()
  const s: Scope = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID(), assistantId: randomUUID(), workspaceId: randomUUID() }
  const appointmentId = randomUUID()
  const projectId = randomUUID(), saved = new Map<string, ProjectPipelineSavedConfiguration>()
  let allowed = true, configured = 0
  capabilities.register(ProjectAccessRuntimeCapability, {
    async listReadable() { return [] }, async assertEdit(c) { return this.assertManage(c) },
    async assertManage(c) {
      assert.equal(c.projectId, projectId); assert.equal(c.actor.tenantId, s.tenantId); assert.equal(c.actor.userId, s.userId)
      if (!allowed) throw new Error('access_denied')
      return { projectId, role: 'owner', canManage: true, archived: false }
    }
  })
  capabilities.register(ProjectPipelineCatalogRuntimeCapability, {
    async list() { return { canManage: true,
      items: contribution.configurations.filter(config => config.template.projectTypes?.some(type => type.projectTypeKey === projectTypeKey)).map(configuration => ({ contributionKey: contribution.key, configuration,
        assistants: [{ id: s.assistantId, name: 'Reviewer', publishedVersion: '2', roleKey: 'correctness', appointmentId }],
        form: contribution.forms.find(form => form.templateRef === configuration.binding.templateRef) })) } },
    async configure(_context, input) {
      const prior = saved.get(input.requestId)
      if (prior) return { bindingId: prior.id, revision: 1, definitionDigest: 'a'.repeat(64) }
      const source = contribution.configurations.find(item => item.binding.templateRef === input.templateRef)!
      const form = contribution.forms.find(item => item.templateRef === input.templateRef)!
      const configuration = configureProjectPipelineFromForm(source, form, { ...input, assistants: {
        correctness: { xpertId: s.assistantId, appointmentId: input.appointmentIds.correctness }
      } })
      saved.set(input.requestId, { id: input.requestId, revision: 1, createdAt: new Date().toISOString(), configuration }); configured++
      return { bindingId: input.requestId, revision: 1, definitionDigest: 'a'.repeat(64) }
    },
    async binding(_context, id) { const result = saved.get(id); if (!result) throw new Error('missing'); return result },
    async bindings() { return { items: [...saved.values()], next: null } }
  })
  capabilities.register(ProjectPipelineCommandsRuntimeCapability, {
    async configure(context, { requestId, configuration }) {
      assert.equal(context.projectId, projectId)
      if (!saved.has(requestId)) saved.set(requestId, { id: requestId, revision: 1, createdAt: new Date().toISOString(), configuration })
      return { bindingId: requestId, revision: 1, definitionDigest: 'a'.repeat(64) }
    },
    async start() { throw new Error('unused') }, async nextRound() { throw new Error('unused') },
    async cancel() { throw new Error('unused') }, async decide() { throw new Error('unused') }
  })
  return { appointmentId, catalog: new ReviewPipelineCatalog(capabilities), s, projectId, saved, configured: () => configured,
    revoke: () => { allowed = false } }
}

test('template selection works with no saved configuration and filters by explicit source', async () => {
  const f = fixture()
  assert.equal(f.saved.size, 0)
  const catalog = await f.catalog.list(f.s, f.projectId, 'github')
  assert.deepEqual(catalog.templates.map(item => item.templateRef), ['code-review.pull-request@1.2.0', 'code-review.pull-request-light@1.2.0'])
  assert.equal(catalog.templates[0].assistantSlots[0].candidates[0].appointmentId, f.appointmentId)
  assert.equal(catalog.templates[0].assistantSlots[2].candidates.length, 0)
  assert.equal(catalog.templates[0].assistantSlots.length, 3)
  assert.equal(catalog.templates[1].assistantSlots.length, 1)
  const local = await f.catalog.list(f.s, f.projectId, 'local_git')
  assert.deepEqual(local.templates.map(item => item.templateRef), ['code-review.local-git@1.2.0'])
})
test('inline configuration uses the registered template and returns a reusable binding with retry identity', async () => {
  const f = fixture(), requestId = randomUUID()
  const input = { requestId, sourceKind: 'github' as const, contributionKey: 'code-review', templateRef: 'code-review.pull-request-light@1.2.0',
    appointmentIds: { correctness: f.appointmentId }, parameters: { requireChecks: false, requiredChecks: ['unit'], blockingPriorities: ['P0' as const] } }
  const result = await f.catalog.configure(f.s, f.projectId, input)
  assert.deepEqual(result, { projectId: f.projectId, bindingId: requestId })
  assert.deepEqual(await f.catalog.configure(f.s, f.projectId, input), result)
  assert.equal(f.configured(), 1)
  const config = f.saved.get(result.bindingId)!.configuration
  assert.equal(config.binding.executorBindings?.correctness.selectionKey, f.s.assistantId)
  assert.deepEqual(config.binding.parameters, input.parameters)
  assert(config.template.nodes.some(node => node.kind === 'human_gate'))
  assert.equal(config.binding.executorBindings?.security, undefined)
})
test('repository publication binds the selected Assistants once per source configuration and publication mode', async () => {
  const f = fixture()
  const source = await f.catalog.configure(f.s, f.projectId, { requestId: randomUUID(), sourceKind: 'github', contributionKey: 'code-review',
    templateRef: 'code-review.pull-request-light@1.2.0', appointmentIds: { correctness: f.appointmentId },
    parameters: { requireChecks: true, requiredChecks: ['build'], blockingPriorities: ['P1'] } })
  for (const mode of ['store', 'comment'] as const) {
    const bindingId = (await f.catalog.configurePublication(f.s, source, mode))!
    assert.notEqual(bindingId, source.bindingId)
    const value = await f.catalog.validate(f.s, { ...source, bindingId }, 'github', mode)
    assert.equal(value.configuration.binding.executorBindings?.correctness.selectionKey, f.s.assistantId)
    assert.equal(await f.catalog.configurePublication(f.s, source, mode), bindingId)
    await assert.rejects(f.catalog.validate(f.s, { ...source, bindingId }), /pipeline_configuration_mismatch/)
  }
  assert.equal(f.saved.size, 3)
  f.revoke()
  await assert.rejects(f.catalog.configurePublication(f.s, source, 'comment'), /pipeline_project_unavailable/)
})

test('inline setup rejects source mismatch, unregistered versions, unauthorized Assistants and topology overrides', async () => {
  const f = fixture()
  const input = { requestId: randomUUID(), sourceKind: 'github' as const, contributionKey: 'code-review', templateRef: 'code-review.pull-request-light@1.2.0',
    appointmentIds: { correctness: f.appointmentId }, parameters: { requireChecks: true, requiredChecks: [], blockingPriorities: ['P0' as const] } }
  await assert.rejects(f.catalog.configure(f.s, f.projectId, { ...input, templateRef: 'code-review.local-git@1.2.0' }), /pipeline_template_unavailable/)
  await assert.rejects(f.catalog.configure(f.s, f.projectId, { ...input, templateRef: 'code-review.pull-request-light@9.0.0' }), /pipeline_template_unavailable/)
  await assert.rejects(f.catalog.configure(f.s, f.projectId, { ...input, contributionKey: 'another-plugin' }), /pipeline_template_unavailable/)
  await assert.rejects(f.catalog.configure(f.s, f.projectId, { ...input, appointmentIds: { correctness: randomUUID() } }), /pipeline_assistant_required/)
  await assert.rejects(f.catalog.configure(f.s, f.projectId, { ...input, appointmentIds: { correctness: f.appointmentId, owner: f.s.assistantId } }), /pipeline_assistant_required/)
  assert.equal(reviewPipelineConfigureSchema.safeParse({ ...input, configuration: { nodes: [] } }).success, false)
  assert.equal(reviewPipelineSetupSchema.safeParse({ ...input, parameters: { ...input.parameters, blockingPriorities: [] } }).success, false)
  assert.equal(f.configured(), 0)
  f.revoke()
  await assert.rejects(f.catalog.configure(f.s, f.projectId, input), /access_denied/)
})


test('validates only current coding review bindings', async () => {
  const f = fixture()
  const result = await f.catalog.configure(f.s, f.projectId, {
    requestId: randomUUID(), sourceKind: 'github', contributionKey: 'code-review',
    templateRef: 'code-review.pull-request-light@1.2.0', appointmentIds: { correctness: f.appointmentId },
    parameters: { requireChecks: true, requiredChecks: [], blockingPriorities: ['P0', 'P1'] }
  })
  const saved = await f.catalog.validate(f.s, result)
  assert.equal(saved.configuration.template.version, '1.2.0')
  saved.configuration.template.version = '1.0.0'
  saved.configuration.binding.templateRef = 'code-review.pull-request-light@1.0.0'
  await assert.rejects(f.catalog.validate(f.s, result), /pipeline_configuration_mismatch/)
})

test('retired projects expose no review templates', async () => {
  const f = fixture('review')
  for (const source of ['github', 'local_git'] as const)
    assert.deepEqual((await f.catalog.list(f.s, f.projectId, source)).templates, [])
})
