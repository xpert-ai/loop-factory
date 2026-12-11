import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { DefaultRuntimeCapabilityRegistry, AgentSandboxProcessCapability, ArtifactsRuntimeCapability,
  ArtifactContentRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery } from '../dist/delivery.js'
import { handleFor, taskFile } from '../dist/handoff.js'

function fixture() {
  const invocationId=randomUUID(), projectId=randomUUID(), files=new Map([['implement.md',Buffer.from('Implementation checked')],['candidate.tgz',Buffer.from('candidate')]])
  const receipt={version:1,invocationId,processId:randomUUID(),environmentId:'original',workspacePath:'/workspace',executionDirectory:'/workspace/.agent-invocations/'+invocationId}
  const containers=new Map(),versions=new Map(),contents=new Map(),calls=[]
  let lost=false,unavailable=false
  const artifacts={
    async createArtifact(input){calls.push(['container',input]);let a=containers.get(input.source.resourceId);if(!a){a={id:randomUUID(),...input.scope};containers.set(input.source.resourceId,a)}return a},
    async listArtifactVersions({artifactId}){return versions.has(artifactId)?[versions.get(artifactId)]:[]},
    async ensureArtifactVersion(input){calls.push(['version',input]);const prior=versions.get(input.artifactId);assert(!prior||prior.sha256===input.sha256);const version=prior??{id:randomUUID(),...input};versions.set(input.artifactId,version);if(lost){lost=false;throw Error('lost commit response')}return {version,outcome:prior?'reused':'created'}}
  }
  const capabilities=new DefaultRuntimeCapabilityRegistry().register(ArtifactsRuntimeCapability,artifacts)
    .register(ArtifactContentRuntimeCapability,{async write({artifactId,buffer}){const sha=createHash('sha256').update(buffer).digest('hex');const path=artifactId+'/'+sha;contents.set(path,Buffer.from(buffer));return {source:'platform.workspace.files',filePath:path}}})
  const context={invocationId,scope:{projectId,tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID()},
    capabilities:new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability,{
      async readFile(actual,path){assert.deepEqual(actual,receipt);if(unavailable)throw Error('private details');if(!files.has(path))throw Object.assign(Error('missing'),{code:'ENOENT'});const buffer=files.get(path);return {buffer,sha256:createHash('sha256').update(buffer).digest('hex')}},
      async start(){throw Error('Recovery must never execute')},async prepare(){throw Error('Recovery must never prepare')}
    })}
  const request={delivery:{mode:'files',paths:['implement.md','candidate.tgz']},result:{text:'Agent report',data:{kept:true}}}
  return {context,receipt,request,files,versions,contents,calls,service:()=>new CodingOutputDelivery(capabilities),
    lost:()=>{lost=true},unavailable:value=>{unavailable=value},collect:()=>new CodingOutputDelivery(capabilities).collect(handleFor(receipt),request,context)}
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
  assert.equal(recovered.export.status,'completed');assert.equal(recovered.artifacts[0].versionId,prior)
  assert.equal(f.versions.size,2)
})
test('changed output after a lost response cannot replace the original immutable version',async()=>{
  const f=fixture();f.lost();await f.collect();const original=[...f.versions.values()][0].id
  f.files.set('implement.md',Buffer.from('modified'));const result=await f.collect()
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
