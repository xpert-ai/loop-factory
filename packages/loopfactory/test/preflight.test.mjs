import 'reflect-metadata'
import { installedTemplate } from './catalog-fixture.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineCatalogRuntimeCapability,
  ProjectPipelineConfigurationRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { LoopFactoryCatalog, sops } from '../dist/catalog.js'
import { CodingIntegrationsCapability } from '../modules/coding-runtimes/dist/contracts.js'

const sopKey = 'loopfactory.package-local@1', templateRef = 'loopfactory.package-local@1.1.0'
function fixture(ref = templateRef, source = { contributionKey: 'loopfactory-files', parameters: {} }) {
  const registry = new DefaultRuntimeCapabilityRegistry()
  const context = { actor: { tenantId: 'tenant', organizationId: 'org', userId: 'owner' }, projectId: 'project' }
  const state = { readable: true, source: 'ready', valid: true, sourceReads: 0,
    assistants: ['developer', 'verifier'].map(id => ({ id, name: id, appointmentId: 'term-' + id, roleKey: id, publishedVersion: '1' })) }
  const binding = id => ({ id, revision: 1, configuration: { template: {}, binding: { templateRef: ref, parameters: structuredClone(source.parameters),
    executorBindings: Object.fromEntries(state.assistants.map(role => [role.id, { kind: 'assistant', roleKey: role.id, appointmentId: role.appointmentId, selectionKey: role.id }])) } } })
  state.bindings = [binding('one')]
  registry.register(ProjectAccessRuntimeCapability, { async listReadable(input) {
    assert.deepEqual(input.actor, context.actor)
    assert.deepEqual(input.projectIds, ['project'])
    return state.readable ? [{ projectId: 'project', archived: false }] : []
  } })
  registry.register(ProjectPipelineCatalogRuntimeCapability, {
    async list(scope, options) {
      assert.deepEqual(scope, context); assert.equal(options.protocol, 3)
      return { items: [{ contributionKey: source.contributionKey, configuration: binding('catalog').configuration, assistants: state.assistants }], canManage: true }
    },
    async bindings(scope) { assert.deepEqual(scope, context); return { items: state.bindings, next: null } },
    async binding(scope, id) {
      assert.deepEqual(scope, context)
      const row = state.bindings.find(item => item.id === id)
      if (!row) throw Error('binding denied')
      return row
    }
  })
  registry.register(ProjectPipelineConfigurationRuntimeCapability, { async check() { return { valid: state.valid } } })
  registry.register(CodingIntegrationsCapability, { async sources(actor) {
    assert.deepEqual(actor, context.actor); state.sourceReads++
    return [{ descriptor: { id: 'independent-adapter', label: { en_US: 'External source', zh_Hans: '外部来源' },
      runtime: { provider: 'unknown-provider', reference: 'unknown-profile' } }, status: { state: state.source, reason: state.reason,
      management: { provider: 'external', viewKey: 'external__accounts' }, identity: 'must not expose' } }]
  } })
  return { state, binding, context, service: new LoopFactoryCatalog(registry) }
}
test('configured external source and published binding never imply execution readiness or expose identity', async () => {
  const f = fixture(), report = await f.service.preflight(f.context, { sopKey })
  assert.equal(report.bindingId, 'one'); assert.equal(report.state, 'needs_verification')
  assert.equal(report.checks.find(item => item.key === 'execution').state, 'unverified')
  assert.equal(report.sources[0].id, 'independent-adapter')
  assert(!JSON.stringify(report).includes('must not expose'))
})
test('ambiguous bindings require explicit selection and a wrong binding is denied before account reads', async () => {
  const f = fixture(); f.state.bindings.push(f.binding('two'))
  assert.equal((await f.service.preflight(f.context, { sopKey })).bindingId, null)
  assert.equal((await f.service.preflight(f.context, { sopKey, bindingId: 'two' })).bindingId, 'two')
  const reads = f.state.sourceReads
  await assert.rejects(f.service.preflight(f.context, { sopKey, bindingId: 'foreign' }), /denied/)
  assert.equal(f.state.sourceReads, reads)
})
test('access, account revocation and configuration are rechecked on every read', async () => {
  const f = fixture(); await f.service.preflight(f.context, { sopKey })
  f.state.source = 'signed_out'
  const revoked = await f.service.preflight(f.context, { sopKey })
  assert.equal(revoked.state, 'blocked'); assert(revoked.nextActions.includes('configure_coding_account'))
  f.state.valid = false
  assert.equal((await f.service.preflight(f.context, { sopKey })).checks.find(item => item.key === 'configuration').state, 'blocked')
  f.state.readable = false
  const reads = f.state.sourceReads
  await assert.rejects(f.service.preflight(f.context, { sopKey }), /not readable/)
  assert.equal(f.state.sourceReads, reads)
})
test('missing roles and a standard SOP that has not been imported produce concrete blockers', async () => {
  const f = fixture(); f.state.assistants = []
  const report = await f.service.preflight(f.context, { sopKey })
  assert.equal(report.checks.find(item => item.key === 'roles').code, 'roles_unavailable')
  for (const key of ['loopfactory.feature-pr@1', 'loopfactory.bugfix@1', 'loopfactory.design@1', 'loopfactory.frontend@1', 'loopfactory.release@1']) {
    const standard = await f.service.preflight(f.context, { sopKey: key })
    assert.equal(standard.checks[0].code, 'template_not_in_project')
    assert.equal(standard.state, 'blocked')
  }
})

test('an imported frontend binding leaves preview and browser access unverified', async () => {
  const f = fixture('agent-plugin:loopfactory-standard-sops:frontend@1.0.1', installedTemplate('frontend'))
  const report = await f.service.preflight(f.context, { sopKey: 'loopfactory.frontend@1' })
  assert.equal(report.bindingId, 'one')
  assert.equal(report.state, 'needs_verification')
  for (const key of ['preview', 'browser']) {
    assert.equal(report.checks.find(c => c.key === key).state, 'unverified')
  }
  assert(report.nextActions.includes('verify_preview_access'))
  assert(report.nextActions.includes('verify_browser_interactions'))
  assert.equal(f.state.sourceReads, 0)
  const other = fixture()
  const local = await other.service.preflight(other.context, { sopKey })
  assert(!local.checks.some(c => ['preview', 'browser'].includes(c.key)))
})

test('implemented package SOP is discoverable without inventing a formal-accept gate, while live execution remains unverified', async () => {
  const f = fixture(), catalog = await f.service.catalog(f.context)
  const local = catalog.sops.find(item => item.key === sopKey)
  assert.equal(local.status, 'scenario-adapter')
  assert.equal(local.availability, 'in-project-catalog')
  assert.equal(catalog.sops.find(item => item.key === 'loopfactory.feature-pr@1').status, 'declarative-template')
  assert.equal((await f.service.preflight(f.context, { sopKey })).state, 'needs_verification')
})

test('release requires a separate verifier and never infers approval from a valid binding', async () => {
  const f = fixture('agent-plugin:loopfactory-standard-sops:release@1.0.1', installedTemplate('release'))
  const input = { sopKey: 'loopfactory.release@1' }
  const roles = f.state.bindings[0].configuration.binding.executorBindings
  roles.operator = roles.verifier
  const blocked = await f.service.preflight(f.context, input)
  assert.equal(blocked.state, 'blocked')
  assert(blocked.nextActions.includes('bind_independent_verifier'))
  roles.operator = roles.developer
  const report = await f.service.preflight(f.context, input)
  assert.equal(report.state, 'needs_verification')
  assert.equal(report.checks.find(c => c.key === 'independence').state, 'passed')
  for (const key of ['candidate', 'target', 'verification']) {
    assert.equal(report.checks.find(c => c.key === key).state, 'unverified')
  }
  assert.equal(f.state.sourceReads, 0)
})

test('a foreign contribution with the same template reference cannot supply a package setup', async () => {
  const { projectSops } = await import('../dist/catalog.js')
  const result = projectSops({ items: [{ contributionKey: 'unrelated', configuration: { template: {}, binding: { templateRef } } }] })
  assert.equal(result.find(sop => sop.key === sopKey).templates.length, 0)
})

test('does not reuse a saved binding from another installation or release of a standard template', async () => {
  const [ref] = sops.find(sop => sop.key === 'loopfactory.frontend@1').refs
  for (const change of [{ bindingId: installedTemplate('frontend').parameters.pipelineTemplate.bindingId },
    { contentDigest: 'c'.repeat(64) }, { version: '2.0.0' }]) {
    const f = fixture(ref, installedTemplate('frontend'))
    Object.assign(f.state.bindings[0].configuration.binding.parameters.pipelineTemplate, change)
    const input = { sopKey: 'loopfactory.frontend@1' }
    assert.equal((await f.service.preflight(f.context, input)).bindingId, null)
    await assert.rejects(f.service.preflight(f.context, { ...input, bindingId: 'one' }), /sop_binding_mismatch/)
  }
})

test('a different ready account never satisfies a missing explicit selection', async () => {
  const f = fixture()
  f.state.bindings[0].configuration.binding.parameters = { codingSource: 'missing' }
  const report = await f.service.preflight(f.context, { sopKey })
  assert.deepEqual(report.sources, [])
  assert.equal(report.checks.find(item => item.key === 'accounts').code, 'coding_source_missing')
  assert.equal(report.state, 'blocked')
})

test('a Computer profile waits for scoped runtime checks and cannot satisfy automatic sandbox selection', async () => {
  const f = fixture()
  f.state.source = 'unavailable'
  f.state.reason = 'runtime_check_required'
  const params = f.state.bindings[0].configuration.binding.parameters
  params.codingSource = 'independent-adapter'
  const explicit = await f.service.preflight(f.context, { sopKey })
  assert.equal(explicit.state, 'needs_verification')
  const account = explicit.checks.find(check => check.key === 'accounts')
  assert.equal(account.state, 'unverified')
  assert.equal(account.code, 'coding_runtime_check_required')
  assert.ok(!explicit.nextActions.includes('configure_coding_account'))
  params.codingSource = 'auto'
  const automatic = await f.service.preflight(f.context, { sopKey })
  assert.equal(automatic.state, 'blocked')
  assert.deepEqual(automatic.sources, [])
  assert.equal(automatic.checks.find(check => check.key === 'accounts').code, 'coding_source_required')
})
