import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { configForm } from '../dist/config.js'
import { CodingAccountView } from '../dist/accounts/view.js'
import { CodingAccountMiddleware, ACCOUNT_FEATURE } from '../dist/accounts/middleware.js'
import { ACCOUNT_PROVIDER, ACCOUNT_VIEW } from '../dist/extensions/local-contributions.js'

const actor = { tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID() }
const accountId = randomUUID()
const context = {...actor,hostType:'agent',hostId:randomUUID()}
function fixture(){
 const calls=[]
 const item={descriptor:{id:'fixture.source',contractVersion:1,label:{en_US:'Local',zh_Hans:'本地'},agent:'codex',sourceId:'fixture',runtime:{provider:'fixture',reference:'fixture'},handoff:{schema:'loopfactory.files',version:1}},status:{state:'ready',management:{provider:ACCOUNT_PROVIDER,viewKey:ACCOUNT_VIEW}}}
 const row={id:accountId,label:'Personal',agent:'codex',revision:4,method:'account',status:'ready',identity:'Fixture',protectedState:'MUST_NOT_LEAK',tenantId:actor.tenantId}
 const store={cipher:{configured:()=>true},async defaultSelection(){return{accountId,revision:2}},async list(){return[row]},async read(scope){assert.deepEqual(scope,actor);return {revision:4,method:'account',status:'ready',identity:'Fixture',protectedState:'MUST_NOT_LEAK',tenantId:actor.tenantId}}}
 const sources={async sources(scope){assert.deepEqual(scope,actor);return [item]}}
 const service={async configureKey(...args){calls.push(args)},async signOut(...args){calls.push(args)}}
 return {view:new CodingAccountView(sources,service,store,{ready:async()=>false,observeLogin:async()=>null}),item,calls}
}
test('account View uses its own feature and exposes no model credential tools',()=>{
 const {view}=fixture(), middleware=new CodingAccountMiddleware()
 const manifest=view.getViewManifests(context,'agent.workbench.fixed')[0]
 assert.deepEqual(manifest.activation.requiredFeatures,[ACCOUNT_FEATURE])
 assert.ok(middleware.meta.features.includes(ACCOUNT_FEATURE))
 assert.deepEqual(middleware.getToolNames(),[])
 assert.deepEqual(middleware.createMiddleware({},{}).tools,[])
 assert.deepEqual(manifest.clientCommands,[{key:'workbench.navigation.open'}])
 assert.equal(manifest.dataSource.cache.enabled,false)
})
test('DTO allowlist omits encrypted state, scope ids and unavailable execution claims',async()=>{
 const {view}=fixture(),data=await view.getViewData(context,ACCOUNT_VIEW,{})
 assert.equal(data.meta.account.revision,4)
 assert.equal(data.meta.account.executionReady,false)
 assert.equal(data.meta.account.nativeLoginReady,false)
 assert.ok(!JSON.stringify(data).includes('MUST_NOT_LEAK'))
 assert.ok(!JSON.stringify(data).includes(actor.tenantId))
 await assert.rejects(view.getViewData(context,ACCOUNT_VIEW,{parameters:{userId:randomUUID()}}))
 await assert.rejects(view.getViewData({...context,userId:undefined},ACCOUNT_VIEW,{}))
})
test('an unfamiliar source delegates management without creating a local account; missing references survive',async()=>{
 const {view,item}=fixture();item.status.management={provider:'unseen.accounts',viewKey:'manage'}
 const data=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id})
 assert.equal(data.meta.account,null)
 assert.equal(data.meta.selected.status.management.provider,'unseen.accounts')
 const missing=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:'removed.source'})
 assert.equal(missing.meta.selected,null);assert.equal(missing.meta.missingSelection,true)
})
test('mutations accept only narrow fields and derive account ownership from the authenticated View',async()=>{
 const {view,calls}=fixture()
 await view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',{input:{agent:'codex',accountId,revision:4,apiKey:'synthetic-key'}})
 assert.deepEqual(calls[0],[actor,'codex',4,'synthetic-key',accountId])
 await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',{input:{agent:'codex',accountId,revision:4,apiKey:'x',userId:randomUUID()}}))
 await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,'read_credentials',{input:{}}),/action_unavailable/)
 assert.equal(calls.length,1)
})
test('public contracts support CJS consumers without loading the account/server module',()=>{
 const require=createRequire(import.meta.url)
 const contract=require('../dist/contracts.cjs')
 assert.equal(contract.CodingIntegrationsCapability.id,'loopfactory_runtimes.integrations')
 assert.deepEqual(Object.keys(contract).sort(),['CODING_CONTRIBUTION','CODING_CONTRIBUTIONS','CodingIntegrationsCapability','NAMESPACE'])
})

test('an unavailable account selection never falls back to the default account',async()=>{
 const {view}=fixture()
 const result=await view.getViewData(context,ACCOUNT_VIEW,{parameters:{accountId:randomUUID()}})
 assert.equal(result.meta.account,null)
 assert.equal(result.meta.missingAccountSelection,true)
 assert.equal(result.meta.defaultAccountId,accountId)
 await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,'start_login',{input:{agent:'codex',revision:4}}))
})

test('Claude accepts API keys only and never polls or starts Codex device login',async()=>{
  const {view,item,calls}=fixture()
  item.descriptor.agent='claude'
  view.store.list=async (_scope,agent)=>{
    assert.equal(agent,'claude')
    return [{id:accountId,label:'Claude',agent,method:'api_key',status:'ready',revision:4}]
  }
  view.sessions={ready:async (scope,agent)=>agent==='claude',observeLogin:async()=>assert.fail('unexpected poll'),
    startLogin:async()=>assert.fail('unexpected login'),cancelLogin:async()=>assert.fail('unexpected cancel')}
  const data=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id})
  assert.equal(data.meta.account.nativeLoginReady,false)
  assert.equal(data.meta.account.executionReady,true)
  assert.equal(data.meta.account.challenge,null)
  const input={agent:'claude',revision:4,accountId}
  for (const action of ['start_login','cancel_login']) {
    await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,action,{input}),{name:'ZodError'})
  }
  await view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',{input:{...input,apiKey:'synthetic'}})
  assert.deepEqual(calls,[[actor,'claude',4,'synthetic',accountId]])
  await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',
    {input:{...input,agent:'unknown',apiKey:'synthetic'}}),{name:'ZodError'})
})

test('account actions and runtime settings provide all three labels',()=>{
  const {view}=fixture()
  const [manifest]=view.getViewManifests(context,'agent.workbench.main')
  const settings=Object.values(configForm.properties)
  const labels=[manifest.title,...manifest.actions.map(action=>action.label),...manifest.parameters.map(p=>p.label),
    ...settings.map(field=>field.title),configForm.properties.proxyUrl.description]
  for(const label of labels)for(const locale of ['en_US','zh_Hans','zh_Hant'])
    assert.ok(label[locale]?.trim(),locale+' missing on '+label.en_US)
})
