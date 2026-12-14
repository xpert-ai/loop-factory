// Synthetic storage for fault injection only. Reuse the same instance across provider restarts.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { DefaultRuntimeCapabilityRegistry, ArtifactsRuntimeCapability, ArtifactContentRuntimeCapability } from '@xpert-ai/plugin-sdk'

export function artifactStore() {
  const containers = new Map(), versions = new Map(), contents = new Map(), calls = []
  let loseResponse = false
  const artifacts = {
    async findArtifactBySource({ resourceId }) { return containers.get(resourceId) ?? null },
    async createArtifact(input) {
      calls.push(['container', input])
      const { resourceId } = input.source
      if (!containers.has(resourceId)) {
        containers.set(resourceId, { id: randomUUID(), status: 'active', ...input.scope, ...input.source })
      }
      return containers.get(resourceId)
    },
    async listArtifactVersions({ artifactId, idempotencyKey }) {
      const version = versions.get(artifactId)
      return version?.idempotencyKey === idempotencyKey ? [version] : []
    },
    async ensureArtifactVersion(input) {
      calls.push(['version', input])
      const prior = versions.get(input.artifactId)
      if (prior && prior.sha256 !== input.sha256) throw Error('idempotency conflict')
      assert.equal(input.expectedCurrentVersionId, null)
      const version = prior ?? { id: randomUUID(), status: 'active', ...input }
      versions.set(input.artifactId, version)
      if (loseResponse) {
        loseResponse = false
        throw Error('lost commit response')
      }
      return { version, outcome: prior ? 'reused' : 'created' }
    }
  }
  const content = {
    async write({ artifactId, buffer }) {
      calls.push(['write', artifactId])
      const filePath = artifactId + '/' + createHash('sha256').update(buffer).digest('hex')
      contents.set(filePath, Buffer.from(buffer))
      return { source: 'platform.workspace.files', filePath }
    }
  }
  const capabilities = new DefaultRuntimeCapabilityRegistry()
    .register(ArtifactsRuntimeCapability, artifacts).register(ArtifactContentRuntimeCapability, content)
  return { capabilities, artifacts, containers, versions, contents, calls, lost() { loseResponse = true } }
}
