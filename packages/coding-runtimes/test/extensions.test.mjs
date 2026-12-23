import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { SYSTEM_GLOBAL_SCOPE, resolveTenantGlobalScopeKey, setDefaultTenantId, StrategyBus,
  PLUGIN_METADATA_KEY, PLUGIN_VERSION_METADATA_KEY, ORGANIZATION_METADATA_KEY } from '@xpert-ai/plugin-sdk'
import { CodingIntegrations } from '../dist/extensions/catalog.js'
import { CodingContributionProvider } from '../dist/extensions/provider.js'
import { CODING_CONTRIBUTION, CODING_CONTRIBUTIONS } from '../dist/contracts.js'

setDefaultTenantId(randomUUID())
const actor = { tenantId:randomUUID(), organizationId:randomUUID(), userId:randomUUID() }
const source = { kind:'plugin',pluginName:'synthetic-coding-extension',pluginVersion:'1.0.0',scopeKey:SYSTEM_GLOBAL_SCOPE }
function contribution(id='synthetic.remote.unseen') { return {
  descriptor:{id,contractVersion:1,label:{en_US:'Synthetic source',zh_Hans:'合成来源'},agent:'new-cli',sourceId:id,
    runtime:{provider:'fixture-provider',reference:'fixture-profile'},handoff:{schema:'loopfactory.files',version:1}},
  async status(){return {state:'ready',identity:'fixture identity',management:{provider:'fixture.accounts',viewKey:'manage'}}},
  handoff(invocation){return {invocationId:invocation.id,directory:`delivered/${invocation.id}`,decision:'completed',summary:'Fixture evidence',
    artifacts:[{path:'report.md',sha256:'a'.repeat(64),bytes:10}]}}
} }
const catalog=()=>new CodingIntegrations(new StrategyBus())
const target={bindingId:randomUUID(),provider:'fixture-provider',reference:'fixture-profile',revision:'v1',configuration:{}}

test('unseen external contribution discovers state/management and handoff without core product branches',async()=>{
  const c=catalog(),ext=contribution()
  assert.deepEqual(await c.sources(actor),[])
  c.register(ext.descriptor.id,ext,source)
  const items=await c.sources(actor)
  assert.equal(items[0].descriptor.agent,'new-cli')
  assert.equal(items[0].status.management.viewKey,'manage')
  const pin=c.pin(actor,target),invocation={id:randomUUID(),scope:actor,request:{target}}
  assert.equal(c.readHandoff(actor,pin,invocation).directory,`delivered/${invocation.id}`)
  assert.throws(()=>c.readHandoff(actor,pin,invocation,{operationId:randomUUID(),directory:'other',result:{},artifacts:[]}),/transport_mismatch/)
  c.register(ext.descriptor.id,contribution(),{...source,pluginVersion:'2.0.0'})
  assert.throws(()=>c.readHandoff(actor,pin,invocation),/extension_unavailable/)
  c.remove(source.scopeKey,source.pluginName)
  assert.deepEqual(await c.sources(actor),[])
  assert.throws(()=>c.readHandoff(actor,pin,invocation),/extension_unavailable/)
  c.register(ext.descriptor.id,contribution(),{...source,pluginVersion:'2.0.0'})
  assert.throws(()=>c.readHandoff(actor,pin,invocation),/extension_unavailable/)
})
test('duplicate identities, unsupported contracts and ambiguous execution mappings fail closed',()=>{
  const c=catalog(),ext=contribution();c.register(ext.descriptor.id,ext,source)
  assert.throws(()=>c.register(ext.descriptor.id,contribution(),{...source,pluginName:'another-plugin'}),/conflict/)
  assert.throws(()=>c.register('unsupported',{...ext,descriptor:{...ext.descriptor,id:'unsupported',contractVersion:2}},source))
  c.register('second',contribution('second'),source)
  assert.throws(()=>c.pin(actor,target),/ambiguous/)
})
test('exact tenant/plugin versions, provider mapping and artifact identity remain checked',async()=>{
  const c=catalog(),ext=contribution(),tenant={...source,scopeKey:resolveTenantGlobalScopeKey(actor.tenantId)}
  c.register(ext.descriptor.id,ext,tenant)
  assert.equal((await c.sources({...actor,tenantId:randomUUID(),organizationId:randomUUID()})).length,0)
  const pin=c.pin(actor,target),invocation={id:randomUUID(),scope:actor,request:{target}}
  assert.throws(()=>c.readHandoff({...actor,userId:randomUUID()},pin,invocation),/scope_mismatch/)
  assert.throws(()=>c.readHandoff(actor,pin,{...invocation,request:{target:{...target,provider:'other'}}}),/scope_mismatch/)
  ext.handoff=()=>({invocationId:randomUUID(),directory:'../secrets',decision:'completed',summary:'bad',artifacts:[]})
  assert.throws(()=>c.readHandoff(actor,pin,invocation))
})
test('decorator uses the existing discovery bus and descriptor identity is validated at registration',()=>{
  class Fixture { constructor(){Object.assign(this,contribution())} }
  CodingContributionProvider('synthetic.remote.unseen')(Fixture)
  assert.equal(Reflect.getMetadata(CODING_CONTRIBUTION,Fixture),'synthetic.remote.unseen')
  const c=catalog();c.upsert(new Fixture())
  assert.equal(c.listAllRegistrations().length,1)
  class Wrong extends Fixture {}
  CodingContributionProvider('wrong')(Wrong)
  assert.throws(()=>c.upsert(new Wrong()),/id_mismatch/)
})
test('independent Nest modules discover contributions and process refresh/removal through the public lifecycle bus',async()=>{
  class ExternalSource { constructor(){Object.assign(this,contribution())} }
  CodingContributionProvider('synthetic.remote.unseen')(ExternalSource)
  Reflect.defineMetadata(PLUGIN_METADATA_KEY,source.pluginName,ExternalSource)
  Reflect.defineMetadata(PLUGIN_VERSION_METADATA_KEY,source.pluginVersion,ExternalSource)
  Reflect.defineMetadata(ORGANIZATION_METADATA_KEY,source.scopeKey,ExternalSource)
  class ExternalModule {}
  Module({providers:[ExternalSource]})(ExternalModule)
  class HostModule {}
  Global()(HostModule)
  Module({imports:[ExternalModule],providers:[StrategyBus,CodingIntegrations,{provide:CODING_CONTRIBUTIONS,useExisting:CodingIntegrations}],
    exports:[CODING_CONTRIBUTIONS]})(HostModule)
  const app=await NestFactory.createApplicationContext(HostModule,{logger:false,abortOnError:false})
  try{
    const c=app.get(CodingIntegrations),bus=app.get(StrategyBus)
    assert.equal((await c.sources(actor)).length,1)
    const pin=c.pin(actor,target)
    assert.deepEqual(pin.source,source)
    bus.remove(source.scopeKey,source.pluginName,'uninstall')
    assert.deepEqual(await c.sources(actor),[])
    bus.upsert(CODING_CONTRIBUTION,{instance:new ExternalSource()})
    assert.equal((await c.sources(actor)).length,1)
  }finally{await app.close()}
})
