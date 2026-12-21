import { CliModelProfilesCapability, DefaultRuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import assert from 'node:assert/strict'

export function catalogRuntime(ids = ['codex', 'claude']) {
  const capabilities = new DefaultRuntimeCapabilityRegistry()
  capabilities.register(CliModelProfilesCapability, {
    get(){assert.fail('View must not read CLI configuration')},
    async listCatalog(...args) {
      assert.equal(args.length, 0)
      return ids.map(id => ({ id, version: '1.2.3', displayName: id.toUpperCase(),
        profileKnown: id !== 'unrecognized', nativeLoginSupported: id === 'codex', backgroundSupported: id !== 'aider' }))
    }
  })
  return { capabilities }
}
