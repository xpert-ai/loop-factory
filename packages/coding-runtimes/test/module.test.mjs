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
import { ACCOUNT_VIEW } from '../dist/extensions/codex-contribution.js'

test('the actual plugin module resolves its own discovery/ORM providers and serves the account View',async()=>{
  for(const column of getMetadataArgsStorage().columns.filter(c=>c.target===CodingAgentAccount)){
    if(column.options.type==='timestamptz')column.options.type='datetime'
  }
  process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY=randomBytes(32).toString('base64')
  class HostServices {}
  Global()(HostServices);Module({providers:[StrategyBus,{provide:XPERT_RUNTIME_CAPABILITIES_TOKEN,useValue:new DefaultRuntimeCapabilityRegistry()}],exports:[StrategyBus,XPERT_RUNTIME_CAPABILITIES_TOKEN]})(HostServices)
  class HostModule {}
  Module({imports:[HostServices,TypeOrmModule.forRoot({type:'sqljs',entities:[CodingAgentAccount, CodingAccountDefault],synchronize:true}),plugin.register({config:{}})]})(HostModule)
  const app=await NestFactory.createApplicationContext(HostModule,{logger:false,abortOnError:false})
  try{
    const view=app.get(CodingAccountView),context={tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID(),hostType:'agent'}
    const data=await view.getViewData(context,ACCOUNT_VIEW,{})
    assert.equal(data.items.length,1)
    assert.equal(data.meta.account,null)
    assert.equal(data.meta.localManagement.nativeLoginReady,false)
    const entry=await view.getRemoteComponentEntry(context,ACCOUNT_VIEW,{entry:'accounts'})
    assert.ok(entry.html.includes('xpertai.remote_component'))
  }finally{await app.close()}
})
