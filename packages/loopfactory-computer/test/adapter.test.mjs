import test from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { NativeCodexFiles, PlatformCodexFiles } from '../dist/index.js'
import { CodingIntegrations } from '../../coding-runtimes/dist/extensions/catalog.js'
import { SYSTEM_GLOBAL_SCOPE, StrategyBus, resolveTenantGlobalScopeKey, setDefaultTenantId } from '@xpert-ai/plugin-sdk'

setDefaultTenantId(randomUUID())

test('shared forms omit organization and tenant registrations while personal discovery keeps visible profiles', async () => {
  const actor = { userId: randomUUID(), organizationId: randomUUID(), tenantId: randomUUID() }
  const catalog = new CodingIntegrations(new StrategyBus())
  const first = new NativeCodexFiles(), second = new PlatformCodexFiles()
  const plugin = { kind: 'plugin', pluginName: 'adapter', pluginVersion: '1' }
  catalog.register(first.descriptor.id, first, { ...plugin, scopeKey: actor.organizationId })
  catalog.register(second.descriptor.id, second, { ...plugin, scopeKey: resolveTenantGlobalScopeKey(actor.tenantId) })
  assert.deepEqual(catalog.formSources(), [])
  assert.equal((await catalog.sources(actor)).length, 2)
  const others = await catalog.sources({ ...actor, organizationId: randomUUID() })
  assert.deepEqual(others.map(item => item.descriptor.id), [second.descriptor.id])
  catalog.onModuleDestroy()
})

for (const [Adapter, reference] of [[NativeCodexFiles, 'managed-codex-native'], [PlatformCodexFiles, 'managed-codex-computer']]) {
  test(reference + ' only accepts its settled, owner-scoped project exports', async () => {
    const adapter = new Adapter(), actor = { userId: randomUUID(), organizationId: randomUUID(), tenantId: randomUUID() }
    const catalog = new CodingIntegrations(new StrategyBus())
    const id = randomUUID(), projectId = randomUUID(), operationId = randomUUID()
    const source = { kind: 'plugin', pluginName: 'adapter', scopeKey: SYSTEM_GLOBAL_SCOPE, pluginVersion: '1' }
    const target = { provider: 'codex-computer', reference }
    catalog.register(adapter.descriptor.id, adapter, source)
    assert.equal(catalog.formSources()[0].runtime.reference, reference)
    assert.equal((await catalog.sources(actor))[0].status.reason, 'runtime_check_required')
    const pin = catalog.pin(actor, target)
    assert.equal(catalog.projectSource(actor, pin), 'platform.computer')
    const invocation = { id, request: { target }, scope: { ...actor, projectId }, completionEvidence: 2,
      controlEvidence: { source: 'provider', state: 'settled', outcome: 'succeeded', subject: { kind: 'invocation', id } },
      result: { data: { workingDirectory: '/workspace/projects/' + projectId } } }
    const verified = { operationId, directory: '.loopfactory/test/handoff/1',
      result: { operationId, decision: 'completed', summary: 'tests passed' }, artifacts: [] }
    const read = (i = invocation, v = verified) => catalog.readHandoff(actor, pin, i, v)
    assert.equal(read().invocationId, id)
    assert.throws(() => catalog.readHandoff(actor, pin, invocation), /transport/)
    assert.throws(() => read({ ...invocation, scope: { ...invocation.scope, projectId: randomUUID() } }), /unverified/)
    assert.throws(() => read({ ...invocation, scope: { ...invocation.scope, userId: randomUUID() } }), /scope/)
    assert.throws(() => read({ ...invocation, id: randomUUID() }), /unverified/)
    assert.throws(() => read({ ...invocation, controlEvidence: { ...invocation.controlEvidence, outcome: 'failed' } }), /unverified/)
    assert.throws(() => read({ ...invocation, request: { target: { ...target, reference: 'other' } } }), /scope/)
    assert.throws(() => read(invocation, { ...verified, operationId: randomUUID() }), /invalid/)
    assert.throws(() => read(invocation, { ...verified, result: { ...verified.result, invocationId: id } }), /invalid/)
    catalog.release(adapter)
    assert.throws(() => read(), /unavailable/)
    catalog.onModuleDestroy()
  })
}
