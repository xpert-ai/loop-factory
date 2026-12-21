import { catalogRuntime } from './account-catalog.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { TypeOrmModule } from '@nestjs/typeorm'
import { getMetadataArgsStorage } from 'typeorm'
import { StrategyBus, XPERT_RUNTIME_CAPABILITIES_TOKEN, DefaultRuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import plugin from '../dist/index.js'
import { CodingAgentAccount, CodingAccountDefault } from '../dist/accounts/entity.js'
import { CodingAccountView } from '../dist/accounts/view.js'
import { CodingIntegrations } from '../dist/extensions/catalog.js'
import { ACCOUNT_VIEW } from '../dist/extensions/local-contributions.js'

test('the actual plugin module resolves its own discovery/ORM providers and serves the account View',async()=>{
  for(const column of getMetadataArgsStorage().columns.filter(c=>c.target===CodingAgentAccount)){
    if(column.options.type==='timestamptz')column.options.type='datetime'
  }
  process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY=randomBytes(32).toString('base64')
  class HostServices {}
  Global()(HostServices);Module({providers:[StrategyBus,{provide:XPERT_RUNTIME_CAPABILITIES_TOKEN,useValue:new DefaultRuntimeCapabilityRegistry()}],exports:[StrategyBus,XPERT_RUNTIME_CAPABILITIES_TOKEN]})(HostServices)
  let config = {}
  class HostModule {}
  Module({imports:[HostServices,TypeOrmModule.forRoot({type:'sqljs',entities:[CodingAgentAccount, CodingAccountDefault],synchronize:true}),plugin.register({config,readConfig:async()=>config})]})(HostModule)
  const app=await NestFactory.createApplicationContext(HostModule,{logger:false,abortOnError:false})
  try{
    const view=app.get(CodingAccountView),context={tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID(),hostType:'agent'}
    const data=await view.getViewData(context,ACCOUNT_VIEW,{},catalogRuntime())
    assert.deepEqual(data.items.map(s=>s.descriptor.agent).sort(),['claude','codex'])
    const claude=data.items.find(s=>s.descriptor.agent==='claude')
    assert.equal(claude.descriptor.label.zh_Hant,'Claude Code API 金鑰')
    assert.equal(data.items.find(s=>s.descriptor.agent==='codex').descriptor.label.zh_Hant,'LoopFactory 帳號')
    assert.equal(claude.status.reason,'claude_runtime_disabled')
    assert.equal(claude.descriptor.runtime.provider,'loopfactory-claude')
    assert.equal(claude.descriptor.runtime.reference,'claude-sandbox')
    assert.equal(data.meta.account,null)
    assert.equal(data.meta.localManagement.nativeLoginReady,false)
    const accountId=randomUUID(),selectionId=claude.descriptor.id
    await view.executeViewAction(context,ACCOUNT_VIEW,'create_account',{input:{agent:'claude',accountId,label:'Test Claude'}})
    await view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',
      {input:{agent:'claude',accountId,revision:1,apiKey:'synthetic-key'}})
    const disabled=await view.getViewData(context,ACCOUNT_VIEW,{selectionId},catalogRuntime())
    assert.equal(disabled.meta.selected.status.state,'unavailable')
    assert.equal(disabled.meta.account.state,'ready')
    assert.equal(disabled.meta.account.executionReady,false)
    config={enabled:true,claudeEnabled:true}
    const enabled=await view.getViewData(context,ACCOUNT_VIEW,{selectionId},catalogRuntime())
    assert.equal(enabled.meta.selected.status.state,'ready')
    assert.equal(enabled.meta.account.nativeLoginReady,false)
    assert.equal(enabled.meta.account.method,'api_key')
    assert.equal(enabled.meta.account.executionReady,true)
    const integrations=app.get(CodingIntegrations)
    const {tenantId,organizationId,userId}=context
    const actor={tenantId,organizationId,userId}, target=claude.descriptor.runtime
    const pin=integrations.pin(actor,target), id=randomUUID()
    assert.equal(pin.id,selectionId)
    const invocation={id,scope:actor,request:{target},result:{data:{invocationId:id,
      executionDirectory:'/workspace/.agent-invocations/'+id,decision:'completed',summary:'ok',artifacts:[]}}}
    assert.equal(integrations.readHandoff(actor,pin,invocation).directory,'.agent-invocations/'+id)
    assert.throws(()=>integrations.readHandoff({...actor,userId:randomUUID()},pin,invocation),/scope_mismatch/)
    const codex=enabled.items.find(s=>s.descriptor.agent==='codex')
    assert.throws(()=>integrations.readHandoff(actor,pin,{...invocation,request:{target:codex.descriptor.runtime}}),/scope_mismatch/)
    assert.equal(enabled.items.find(s=>s.descriptor.agent==='codex').status.state,'signed_out')
    assert(!JSON.stringify(enabled).includes('synthetic-key'))
    const other=await view.getViewData({...context,userId:randomUUID()},ACCOUNT_VIEW,{selectionId},catalogRuntime())
    assert.equal(other.meta.accounts.length,0)
    assert.equal(other.meta.selected.status.state,'signed_out')
    const entry=await view.getRemoteComponentEntry(context,ACCOUNT_VIEW,{entry:'accounts'})
    assert.ok(entry.html.includes('xpertai.remote_component'))
  }finally{await app.close()}
})
