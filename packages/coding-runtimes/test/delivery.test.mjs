import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { DefaultRuntimeCapabilityRegistry, AgentSandboxProcessCapability } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery } from '../dist/delivery.js'
import { artifactStore } from './fixtures/artifacts.mjs'
import { handleFor, taskFile } from '../dist/handoff.js'

function fixture() {
  const invocationId=randomUUID(), projectId=randomUUID(), files=new Map([['implement.md',Buffer.from('Implementation checked')],['candidate.tgz',Buffer.from('candidate')]])
  const receipt={version:1,invocationId,processId:randomUUID(),environmentId:'original',workspacePath:'/workspace',executionDirectory:'/workspace/.agent-invocations/'+invocationId}
  const storage=artifactStore(), reads=[]
  let unavailable=false
  const context={invocationId,scope:{projectId,tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID()},
    capabilities:new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability,{
      async readFile(actual,path){reads.push(path);assert.deepEqual(actual,receipt);if(unavailable)throw Error('private details');if(!files.has(path))throw Object.assign(Error('missing'),{code:'ENOENT'});const buffer=files.get(path);return {buffer,sha256:createHash('sha256').update(buffer).digest('hex')}},
      async start(){throw Error('Recovery must never execute')},async prepare(){throw Error('Recovery must never prepare')}
    })}
  const request={delivery:{mode:'files',paths:['implement.md','candidate.tgz']},result:{text:'Agent report',data:{kept:true}}}
  return {context,receipt,request,files,...storage,reads,service:()=>new CodingOutputDelivery(storage.capabilities),
    unavailable:value=>{unavailable=value},collect:(observed)=>new CodingOutputDelivery(storage.capabilities).collect(handleFor(receipt),request,context,observed)}
}
test('exports exact requested files into immutable Artifact content under the original Project',async()=>{
  const f=fixture(),result=await f.collect()
  assert.equal(result.export.status,'completed');assert.deepEqual(result.artifacts.map(a=>a.name),['implement.md','candidate.tgz'])
  assert(result.artifacts.every(a=>a.versionId));assert(f.calls.filter(c=>c[0]==='container').every(c=>c[1].scope.projectId===f.context.scope.projectId&&c[1].scope.userId===f.context.scope.userId))
  f.files.set('implement.md',Buffer.from('changed Project copy'))
  assert([...f.contents.values()].some(b=>b.toString()==='Implementation checked'))
})
test('a new Provider instance recovers a committed version after a lost response without duplicates',async()=>{
  const f=fixture();f.lost();const first=await f.collect();assert.equal(first.export.status,'failed')
  const prior=[...f.versions.values()][0].id;const recovered=await f.collect()
  assert.equal(recovered.export.status,'completed');assert.ok(recovered.artifacts.some(a=>a.versionId===prior))
  assert.equal(f.versions.size,2)
})
test('changed output after a lost response cannot replace the original immutable version',async()=>{
  const f=fixture();f.lost();await f.collect();const original=[...f.versions.values()][0].id
  const committed=[...f.versions.values()][0]
  f.files.set(committed.fileName,Buffer.from('modified'))
  const result=await f.collect()
  assert.equal(result.export.error,'delivery_source_changed');assert.equal([...f.versions.values()][0].id,original)
})
test('temporary file transport failure recovers using original receipt and exact selection',async()=>{
  const f=fixture();f.unavailable(true);const result=await f.collect()
  assert.equal(result.export.error,'delivery_file_unavailable');assert(!JSON.stringify(result).includes('private details'));assert.equal(f.versions.size,0)
  f.unavailable(false);assert.equal((await f.collect()).export.status,'completed')
})
test('missing files are explicit and export does not create partial versions',async()=>{
  const f=fixture();f.files.delete('candidate.tgz');const result=await f.collect()
  assert.equal(result.export.error,'delivery_file_missing:candidate.tgz');assert.equal(f.versions.size,0)
})
test('unsupported archive is explicit, with the original report retained',async()=>{
  const f=fixture();f.request.delivery.mode='archive';const result=await f.collect()
  assert.equal(result.export.status,'unavailable');assert.equal(result.text,'Agent report');assert.equal(f.versions.size,0)
})
test('bounded files, duplicate names and foreign receipts reject without executing',async()=>{
  const f=fixture();f.files.set('candidate.tgz',Buffer.alloc(4*1024*1024+1));assert.equal((await f.collect()).export.error,'delivery_file_too_large')
  f.request.delivery.paths=['a/report.md','b/report.md'];assert.equal((await f.collect()).export.error,'delivery_duplicate_names')
  await assert.rejects(f.service().collect(handleFor({...f.receipt,invocationId:randomUUID()}),f.request,f.context),/does not belong/)
})
test('task instructions preserve the exact requested delivery and handoff scope',()=>{
  const f=fixture(),text=taskFile('Implement',f.receipt,f.request.delivery)
  assert(text.includes(JSON.stringify(f.request.delivery)));assert(text.includes(f.receipt.executionDirectory));assert(text.includes('immutable Artifact versions'))
})

test('one read supplies identical report text and exported bytes for a selected report',async()=>{
  const f=fixture()
  f.request.delivery.reportPath='implement.md'
  const result=await f.collect()
  assert.equal(result.report.status,'completed')
  assert.equal(result.export.status,'completed')
  assert.equal(f.reads.filter(path=>path==='implement.md').length,1)
  assert.equal(result.report.sha256,f.versions.get(result.artifacts[0].id).sha256)
})
test('a lost commit response cannot mix a changed, not yet committed file into the original batch',async()=>{
  const f=fixture()
  f.lost()
  const first=await f.collect()
  assert.equal(first.export.status,'failed')
  assert.equal(f.versions.size,1)
  const original=[...f.versions.values()][0]
  const other=f.request.delivery.paths.find(path=>path!==original.fileName)
  const before=f.files.get(other)
  f.files.set(other,Buffer.alloc(before.length,65))
  const recovered=await f.collect()
  assert.equal(recovered.export.error,'delivery_source_changed')
  assert.equal(f.versions.size,1)
  assert.equal(f.contents.size,1)
  f.files.set(other,before)
  const retried=await f.collect()
  assert.equal(retried.export.status,'completed')
  assert.ok(retried.artifacts.some(a=>a.versionId===original.id))
})
test('a completed report cannot be exported with different bytes during recovery',async()=>{
  const f=fixture()
  f.request.delivery.reportPath='implement.md'
  f.files.delete('candidate.tgz')
  const previous=await f.collect()
  assert.equal(previous.report.status,'completed')
  f.request.result=previous
  f.files.set('candidate.tgz',Buffer.from('restored'))
  f.files.set('implement.md',Buffer.from('modified'))
  const recovery=await f.collect()
  assert.deepEqual(recovery.report,previous.report)
  assert.equal(recovery.text,previous.text)
  assert.equal(recovery.export.error,'delivery_source_changed')
  assert.equal(f.versions.size,0)
})

test('initial fingerprints survive missing files and provider reconstruction before any commit', async () => {
  const f = fixture(), deliveryFiles = []
  const original = f.files.get('candidate.tgz')
  f.files.delete('implement.md')
  const failed = await f.collect(deliveryFiles)
  assert.equal(failed.export.error, 'delivery_file_missing:implement.md')
  assert.equal(f.versions.size, 0)
  assert.deepEqual(deliveryFiles, [{ path: 'candidate.tgz', bytes: original.length,
    sha256: createHash('sha256').update(original).digest('hex') }])
  f.request.result = JSON.parse(JSON.stringify({ ...failed, data: { deliveryFiles } }))
  f.files.set('implement.md', Buffer.from('restored'))
  f.files.set('candidate.tgz', Buffer.from('different'))
  assert.equal((await f.collect()).export.error, 'delivery_source_changed')
  assert.equal(f.calls.length, 0)
  f.files.set('candidate.tgz', original)
  assert.equal((await f.collect()).export.status, 'completed')
})

test('a retry checks invocation, directory, original evidence and malformed receipts before writing', async () => {
  const f = fixture()
  for (const data of [{ invocationId: randomUUID() }, { executionDirectory: '/workspace/other' },
    { deliveryFiles: [{ path: 'candidate.tgz', sha256: 'bad' }] }]) {
    f.request.result.data = data
    assert.equal((await f.collect()).export.error, 'delivery_receipt_invalid')
  }
  f.request.result.data = { artifacts: [{ path: 'candidate.tgz', bytes: 9, sha256: '0'.repeat(64) }] }
  assert.equal((await f.collect()).export.error, 'delivery_source_changed')
  assert.equal(f.calls.length, 0)
})

test('identical retries reuse legacy versions without rewriting or promoting previous content', async () => {
  const f = fixture(), first = await f.collect()
  for (const version of f.versions.values()) version.metadata = null
  f.calls.length = 0
  f.request.delivery.paths.reverse()
  assert.deepEqual((await f.collect()).artifacts, [...first.artifacts].reverse())
  f.files.set('candidate.tgz', Buffer.from('modified'))
  assert.equal((await f.collect()).export.error, 'delivery_source_changed')
  assert.equal(f.calls.length, 0)
})

test('source, account, project and version mismatches never create replacements', async () => {
  const f = fixture()
  await f.collect()
  f.calls.length = 0
  const artifact = [...f.containers.values()][0], version = f.versions.get(artifact.id)
  for (const key of ['userId', 'tenantId', 'organizationId', 'projectId', 'resourceId', 'status']) {
    const value = artifact[key]
    artifact[key] = key === 'status' ? 'deleted' : randomUUID()
    assert.equal((await f.collect()).export.error, 'delivery_artifact_unavailable')
    artifact[key] = value
  }
  version.status = 'deleted'
  assert.equal((await f.collect()).export.error, 'delivery_version_unavailable')
  assert.equal(f.calls.length, 0)
})

test('concurrent writers seeing the same first file cannot mix different second files', async () => {
  const f = fixture()
  const other = new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability, {
    async readFile(receipt, path) {
      const buffer = path === 'implement.md' ? Buffer.from('conflicting copy') : f.files.get(path)
      return { buffer, sha256: createHash('sha256').update(buffer).digest('hex') }
    }
  })
  const results = await Promise.all([f.collect(),
    f.service().collect(handleFor(f.receipt), f.request, { ...f.context, capabilities: other })])
  assert.deepEqual(results.map(result => result.export.status).sort(), ['completed', 'failed'])
  assert.equal(results.find(result => result.export.status === 'failed').export.error, 'delivery_source_changed')
  assert.equal(f.versions.size, 2)
  assert.equal(new Set([...f.versions.values()].map(v => v.metadata.loopfactoryBatchSha256)).size, 1)
})

test('late file selection remains available but must use exact relative paths', async () => {
  const f = fixture()
  delete f.request.delivery.paths
  assert.equal((await f.collect()).export.error, 'delivery_selection_required')
  for (const paths of [['../other'], ['*.md'], ['/workspace/private']]) {
    f.request.paths = paths
    assert.equal((await f.collect()).export.error, 'delivery_selection_invalid')
  }
  assert.equal(f.reads.length, 0)
  f.request.paths = ['candidate.tgz']
  assert.equal((await f.collect()).export.status, 'completed')
})

test('report failures do not publish unrelated fallback text or mismatched content', async () => {
  const f = fixture()
  f.request.delivery = { mode: 'none', reportPath: 'implement.md' }
  for (const [bytes, code] of [[Buffer.from([255]), 'report_unavailable'], [Buffer.alloc(4194305), 'report_too_large']]) {
    f.files.set('implement.md', bytes)
    const output = await f.collect()
    assert.equal(output.report.code, code)
    assert.equal(output.text, '')
  }
  f.request.delivery = { mode: 'files', reportPath: 'implement.md', paths: ['candidate.tgz'] }
  f.files.delete('implement.md')
  f.reads.length = 0
  const missing = await f.collect()
  assert.equal(missing.report.code, 'report_unavailable')
  assert.equal(missing.export.error, 'delivery_file_missing:implement.md')
  assert.equal(f.reads.filter(path => path === 'implement.md').length, 1)
  assert.equal(f.calls.length, 0)
})

test('recovery rejects a changed fixed selection or report before any file read', async () => {
  const f = fixture(), handle = handleFor(f.receipt)
  const delivery = { ...f.request.delivery, reportPath: 'implement.md' }
  handle.metadata.delivery = structuredClone(delivery)
  const collect = (requested, paths) => f.service().collect(handle,
    { ...f.request, delivery: requested, paths }, f.context)
  for (const override of [{ reportPath: 'candidate.tgz' }, { paths: ['candidate.tgz'] },
    { paths: undefined }, { mode: 'archive' }]) {
    await assert.rejects(collect({ ...delivery, ...override }), /delivery_request_mismatch/)
  }
  await assert.rejects(collect(delivery, ['implement.md']), /delivery_request_mismatch/)
  assert.deepEqual(f.reads, [])
  assert.equal((await collect(delivery, [...delivery.paths].reverse())).export.status, 'completed')
})

test('size and count limits stop the whole export before Artifact writes', async () => {
  const f = fixture()
  const names = Array.from({ length: 31 }, (_, i) => 'file-' + i)
  f.request.delivery.paths = names
  assert.equal((await f.collect()).export.error, 'delivery_file_count_limit')
  f.request.delivery.paths = names.slice(0, 7)
  const large = Buffer.alloc(4 * 1024 * 1024)
  for (const path of f.request.delivery.paths) f.files.set(path, large)
  assert.equal((await f.collect()).export.error, 'delivery_total_too_large')
  assert.equal(f.calls.length, 0)
})

test('a new version must confirm its batch digest before exporting another file', async () => {
  const f = fixture()
  const ensure = f.artifacts.ensureArtifactVersion
  f.artifacts.ensureArtifactVersion = async input => {
    const result = await ensure(input)
    return { ...result, version: { ...result.version, metadata: null } }
  }
  assert.equal((await f.collect()).export.error, 'delivery_version_unavailable')
  assert.equal(f.versions.size, 1)
})
