import { catalogRuntime } from './account-catalog.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { configForm } from '../dist/config.js'
import { CodingAccountView } from '../dist/accounts/view.js'
import { CodingAccountMiddleware, ACCOUNT_FEATURE } from '../dist/accounts/middleware.js'
import { ACCOUNT_PROVIDER, ACCOUNT_VIEW, ACCOUNT_VIEW_KEY } from '../dist/extensions/local-contributions.js'

const actor = { tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID() }
const accountId = randomUUID()
const context = {...actor,hostType:'agent',hostId:randomUUID()}
function fixture(){
 const calls=[]
 const item={descriptor:{id:'fixture.source',contractVersion:1,label:{en_US:'Local',zh_Hans:'本地'},agent:'codex',sourceId:ACCOUNT_PROVIDER,runtime:{provider:'fixture',reference:'fixture'},handoff:{schema:'loopfactory.files',version:1}},status:{state:'ready',management:{provider:ACCOUNT_PROVIDER,viewKey:ACCOUNT_VIEW_KEY}}}
 const row={id:accountId,label:'Personal',agent:'codex',revision:4,method:'account',status:'ready',identity:'Fixture',protectedState:'MUST_NOT_LEAK',tenantId:actor.tenantId}
 const store={cipher:{configured:()=>true},async defaultSelection(){return{accountId,revision:2}},async list(){return[row]},async read(scope){assert.deepEqual(scope,actor);return {revision:4,method:'account',status:'ready',identity:'Fixture',protectedState:'MUST_NOT_LEAK',tenantId:actor.tenantId}}}
 const sources={localAccounts(scope){
   assert.deepEqual(scope,actor)
   return new Map(item.descriptor.sourceId===ACCOUNT_PROVIDER ?
    [[item.descriptor.id,{agent:item.descriptor.agent,deviceLogin:item.descriptor.agent==='codex',apiKey:true}]] : [])
 },async sources(scope){assert.deepEqual(scope,actor);return [item]}}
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
 const {view}=fixture(),data=await view.getViewData(context,ACCOUNT_VIEW,{},catalogRuntime())
 assert.equal(data.meta.account.revision,4)
 assert.equal(data.meta.account.executionReady,false)
 assert.equal(data.meta.account.nativeLoginReady,false)
 assert.ok(!JSON.stringify(data).includes('MUST_NOT_LEAK'))
 assert.ok(!JSON.stringify(data).includes(actor.tenantId))
 await assert.rejects(view.getViewData(context,ACCOUNT_VIEW,{parameters:{userId:randomUUID()}},catalogRuntime()))
 await assert.rejects(view.getViewData({...context,userId:undefined},ACCOUNT_VIEW,{},catalogRuntime()))
})
test('an unfamiliar source delegates management without creating a local account; missing references survive',async()=>{
 const {view,item}=fixture();item.descriptor.sourceId='unseen';item.status.management={provider:'unseen.accounts',viewKey:'manage'}
 const data=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id},catalogRuntime())
 assert.equal(data.meta.account,null)
 assert.equal(data.meta.selected.status.management.provider,'unseen.accounts')
 const missing=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:'removed.source'},catalogRuntime())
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
 const result=await view.getViewData(context,ACCOUNT_VIEW,{parameters:{accountId:randomUUID()}},catalogRuntime())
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
  const data=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id},catalogRuntime())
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

test('the account directory respects scope, uses tool IDs for read-only selection and retains no credentials',async()=>{
 const {view}=fixture()
 const ids=['opencode','codex','claude','qwen','kimi','aider','codebuddy','unrecognized']
 const directory=catalogRuntime(ids)
 const result=await view.getViewData(context,ACCOUNT_VIEW,{},directory)
 assert.deepEqual(result.meta.tools.map(t=>t.id),ids)
 assert.equal(result.meta.selectedTool.id,'codex')
 assert.deepEqual(result.meta.localManagement.methods.map(m=>m.action),['start_login','configure_key'])
 for (const toolId of ['opencode','unrecognized']) {
   const data=await view.getViewData(context,ACCOUNT_VIEW,{parameters:{toolId}},directory)
   assert.equal(data.meta.selectedTool.id,toolId)
   assert.equal(data.meta.selected,null)
   assert.equal(data.meta.localManagement,null)
   assert.deepEqual(data.meta.accounts,[])
   assert.equal(data.meta.account,null)
 }
 const restricted=await view.getViewData(context,ACCOUNT_VIEW,{},catalogRuntime(['aider']))
 assert.deepEqual(restricted.items,[])
 assert.equal(restricted.meta.selectedTool.id,'aider')
 const empty=await view.getViewData(context,ACCOUNT_VIEW,{},catalogRuntime([]))
 assert.equal(empty.meta.total,0)
 assert.equal(empty.meta.account,null)
})
test('rejects missing catalog access and conflicting or shadowed selections without falling back',async()=>{
 const {view,item,calls}=fixture()
 await assert.rejects(view.getViewData(context,ACCOUNT_VIEW,{}),/catalog_unavailable/)
 await assert.rejects(view.getViewData(context,ACCOUNT_VIEW,{},{capabilities:{require:()=>({get(){}})}}),/catalog_unavailable/)
 await assert.rejects(view.getViewData(context,ACCOUNT_VIEW,{},catalogRuntime(['codex','codex'])),/catalog_invalid/)
 const bad=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id,parameters:{toolId:'claude'}},catalogRuntime())
 assert.equal(bad.meta.missingSelection,true)
 assert.equal(bad.meta.account,null)
 view.integrations.localAccounts=()=>new Map()
 const shadow=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:item.descriptor.id},catalogRuntime())
 assert.equal(shadow.meta.missingSelection,true)
 assert.deepEqual(shadow.items,[])
 await assert.rejects(view.executeViewAction(context,ACCOUNT_VIEW,'configure_key',
  {input:{agent:'codex',revision:4,accountId,apiKey:'synthetic-key'}}),/source_unavailable/)
 assert.deepEqual(calls,[])
})
test('same-name third party sources stay external and never gain local actions',async()=>{
 const {view,item}=fixture()
 const external={descriptor:{...item.descriptor,id:'external',sourceId:'third-party'},
  status:{state:'ready',management:{provider:'external',viewKey:'external.accounts'}}}
 view.integrations.sources=async()=>[item,external]
 const data=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:'external'},catalogRuntime())
 assert.equal(data.meta.selectedTool,null)
 assert.equal(data.meta.localManagement,null)
 assert.equal(data.meta.account,null)
 assert.deepEqual(data.meta.tools[0].sourceIds,[item.descriptor.id])
 assert.equal(data.meta.selected.status.management.provider,'external')
})
test('directory pagination preserves tool identity and keeps a tool with no source selectable', async()=>{
 const {view}=fixture()
 const ids=[...Array.from({length:20},(_,index)=>'tool_'+index),'codex','aider']
 const viewData=await view.getViewData(context,ACCOUNT_VIEW,{parameters:{page:2,toolId:'aider'}},catalogRuntime(ids))
 assert.deepEqual(viewData.meta.tools.map(t=>t.id),['codex','aider'])
 assert.equal(viewData.meta.selectedTool.id,'aider')
 assert.equal(viewData.meta.selected,null)
 assert.equal(viewData.meta.total,22)
 assert.equal(viewData.meta.localManagement,null)
 assert.equal(viewData.items.length,1)
})

test('clamps restored pages to the current catalog before slicing tools and extensions',async()=>{
 const {view}=fixture()
 for(const [count,page,length] of [[0,1,0],[7,1,7],[20,1,20],[21,2,1],[40,2,20]]) {
  const ids=Array.from({length:count},(_,i)=>'tool_'+i)
  const {meta}=await view.getViewData(context,ACCOUNT_VIEW,{parameters:{page:3}},catalogRuntime(ids))
  assert.equal(meta.page,page)
  assert.equal(meta.tools.length,length)
  assert.deepEqual(meta.tools.map(t=>t.id),ids.slice((page-1)*20))
 }
 const {meta}=await view.getViewData(context,ACCOUNT_VIEW,{selectionId:'removed.source',parameters:{page:2}},catalogRuntime())
 assert.equal(meta.page,1)
 assert.equal(meta.missingSelection,true)
 assert.equal(meta.selected,null)
 assert.equal(meta.account,null)
})
