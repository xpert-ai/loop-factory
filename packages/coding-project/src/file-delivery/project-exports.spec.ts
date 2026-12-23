import { randomUUID } from 'node:crypto'
import { ArtifactsRuntimeCapability, type AgentInvocation, type ArtifactsApi } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { projectDelivery, readProjectExports } from './project-exports'
import { bytesHash } from './files'

describe('immutable project exports', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(async () => { await f.db.destroy() })
  async function setup() {
    const c = f.context(), row = await f.store.begin(c, 'implementation')
    const { delivery, directory } = projectDelivery(row)
    const id = randomUUID(), pluginName = 'fixture.project'
    const paths = [...delivery.paths, delivery.reportPath]
    const committed = new Map<string, Awaited<ReturnType<ArtifactsApi['readArtifactVersion']>>>()
    for (const path of paths) {
      const fileName = path.split('/').pop()!
      const bytes = Buffer.from(fileName === 'result.json' ? JSON.stringify({ operationId: row.id }) : fileName)
      await f.files.put(c, path, bytes)
      const artifactId = randomUUID(), mimeType = 'text/plain'
      committed.set(path, { buffer: bytes, fileName, mimeType,
        artifact: { id: artifactId, ...f.actor, projectId: c.projectId, pluginName, kind: 'file', status: 'active',
          resourceType: 'agent-invocation-output',
          resourceId: id + ':' + bytesHash(Buffer.from(JSON.stringify({ mode: 'files', paths: [path] }))) },
        version: { id: randomUUID(), artifactId, versionNumber: 1, status: 'active', sha256: bytesHash(bytes), mimeType } })
    }
    const readArtifactVersion: ArtifactsApi['readArtifactVersion'] = async input => {
      const item = [...committed.values()].find(x => x.artifact.id === input.artifactId)
      if (!item || item.version.id !== input.artifactVersionId || input.purpose !== 'copy') throw Error('denied')
      return item
    }
    f.capabilities.register(ArtifactsRuntimeCapability.id, { readArtifactVersion })
    const invocation: AgentInvocation = { id, status: 'succeeded', revision: 1,
      scope: { ...f.actor, projectId: c.projectId, parentExecutionId: randomUUID(), callerAgentKey: 'developer' },
      request: { callId: 'test', target: { bindingId: 'selected', reference: 'selected', provider: 'fixture', revision: '1', configuration: {} },
        input: { prompt: 'implement', delivery } }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      result: { text: 'ignored', export: { mode: 'files', status: 'completed' },
        report: { status: 'completed', path: delivery.reportPath, sha256: bytesHash(Buffer.from('report.md')) },
        artifacts: paths.map(path => ({ id: committed.get(path)!.artifact.id, versionId: committed.get(path)!.version.id, paths: [path] })) } }
    const read = () => readProjectExports(f.store, c, row, invocation, pluginName)
    return { c, row, directory, invocation, read, manifest: committed.get(paths[0])!, paths }
  }
  it('checks all three fixed versions against project bytes and isolates retries', async () => {
    const { row, read, directory } = await setup()
    const handoff = await read()
    expect(handoff.result).toEqual({ operationId: row.id })
    expect(handoff.artifacts.map(a => a.path)).toEqual(['candidate.json', 'result.json', 'report.md'])
    const next = await f.store.begin(f.context(), 'implementation')
    expect(projectDelivery(next).directory).not.toBe(directory)
  })
  it.each(['projectId', 'userId', 'resourceId', 'pluginName', 'organizationId', 'tenantId'] as const)(
    'rejects mismatched %s', async key => {
      const { read, manifest } = await setup()
      manifest.artifact[key] = randomUUID()
      await expect(read()).rejects.toThrow()
    })
  it('rejects the wrong report, missing versions, undeclared paths and edited files', async () => {
    const { read, invocation, paths } = await setup()
    const result = invocation.result!, first = result.artifacts![0]
    const version = first.versionId
    delete first.versionId
    await expect(read()).rejects.toThrow()
    first.versionId = version
    first.paths = ['outside']
    await expect(read()).rejects.toThrow()
    first.paths = [paths[0]]
    const report = result.report
    delete result.report
    await expect(read()).rejects.toThrow()
    result.report = report
    f.memory.set(paths[1], Buffer.from('{}'))
    await expect(read()).rejects.toThrow()
  })
})
