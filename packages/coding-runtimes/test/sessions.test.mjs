import { LoopFactoryClaude } from '../dist/claude.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { DataSource, getMetadataArgsStorage } from 'typeorm'
import { DefaultRuntimeCapabilityRegistry, PluginSandboxOperationsCapability, AgentSandboxProcessCapability } from '@xpert-ai/plugin-sdk'
import { CodingAgentAccount, CodingAccountDefault } from '../dist/accounts/entity.js'
import { AccountCipher } from '../dist/accounts/cipher.js'
import { CodingAccountStore } from '../dist/accounts/store.js'
import { CodingAgentAccountService } from '../dist/accounts/service.js'
import { CodingAccountSessions } from '../dist/accounts/sessions.js'
import { configSchema } from '../dist/config.js'
import { LoopFactoryCodex } from '../dist/codex.js'
for(const column of getMetadataArgsStorage().columns.filter(item=>item.target===CodingAgentAccount))if(column.options.type==='timestamptz')column.options.type='datetime'
process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY=randomBytes(32).toString('base64')
const auth=version=>JSON.stringify({auth_mode:'chatgpt',tokens:{access_token:'synthetic-access-'+version,refresh_token:'synthetic-refresh-'+version},last_refresh:new Date().toISOString()})
async function fixture(){
 const db=await new DataSource({type:'sqljs',entities:[CodingAgentAccount, CodingAccountDefault],synchronize:true}).initialize()
 const actor={tenantId:randomUUID(),organizationId:randomUUID(),userId:randomUUID()}
 const store=new CodingAccountStore(db.getRepository(CodingAgentAccount),new AccountCipher()),accounts=new CodingAgentAccountService(store)
 const files=new Map(),events=[];let state={state:'running'},failRelease=false
 const fileApi={
  async preparePrivateFiles(receipt){const processId=typeof receipt==='string'?receipt:receipt.processId;const handle={version:1,environmentId:'original',processId,generation:'one',attachmentId:randomUUID(),directory:'/private'};events.push('private');files.set(processId,new Map());return handle},
  async writePrivateFile(handle,path,content,expected){assert.equal(expected,null);const entries=files.get(handle.processId);if(entries.has(path))throw Error('exists');entries.set(path,Buffer.from(content));return{sha256:'fixture'}},
  async readPrivateFile(handle,path){events.push('read');const buffer=files.get(handle.processId)?.get(path);if(!buffer)throw Error('missing');return{buffer,sha256:'fixture'}},
  async releasePrivateFiles(handle){events.push('release');if(failRelease){failRelease=false;throw Error('transport lost')};files.delete(handle.processId)}
 }
 const operations={...fileApi,
  async prepare({operationId,provider}){events.push('prepare');return{version:1,operationId,processId:randomUUID(),environmentId:'original',provider,workspacePath:'/workspace'}},
  async start(receipt,options,checkpoint){events.push('start');assert.equal(options.privateFiles.processId,receipt.processId);await checkpoint();return state},
  async inspect(){events.push('inspect');return state},async stop(){events.push('stop');state={state:'exited',exitCode:143};return state},
  async logs(){return{stdout:'Open https://auth.openai.com/codex/device and enter ABCD-12345',stderr:'',truncated:false}}
 }
 const registry=new DefaultRuntimeCapabilityRegistry().register(PluginSandboxOperationsCapability,{createScopedApi(scope){assert.deepEqual(scope,{...actor,pluginName:'@xpert-ai/plugin-loopfactory'});return operations}})
 const sessions=()=>new CodingAccountSessions(store,accounts,registry,async()=>configSchema.parse({enabled:true}))
 const receipt=()=>{const id=randomUUID();return{version:1,invocationId:id,processId:id,environmentId:'original',workspacePath:'/workspace',executionDirectory:'/workspace/.agent-invocations/'+id}}
 return{db,actor,store,accounts,files,events,operations,fileApi,sessions,receipt,setState:next=>state=next,failRelease:()=>failRelease=true}
}
async function login(f){
 await f.sessions().startLogin(f.actor,null)
 const found=await f.store.privateRead(f.actor,'codex'),handle=found.state.login.privateFiles
 f.files.get(handle.processId).set('codex/auth.json',Buffer.from(auth(1)))
 f.setState({state:'exited',exitCode:0});await f.sessions().observeLogin(f.actor)
}
test('independent login survives service replacement and exposes only the device challenge',async()=>{
 const f=await fixture();try{
  await f.sessions().startLogin(f.actor,null)
  const challenge=await f.sessions().observeLogin(f.actor)
  assert.deepEqual(Object.keys(challenge).sort(),['code','expiresAt','url'])
  assert.equal(challenge.code,'ABCD-12345')
  await f.sessions().startLogin(f.actor,null)
  assert.equal(f.events.filter(e=>e==='start').length,1)
  const found=await f.store.privateRead(f.actor,'codex')
  f.files.get(found.state.login.privateFiles.processId).set('codex/auth.json',Buffer.from(auth(1)))
  f.setState({state:'exited',exitCode:0});await f.sessions().observeLogin(f.actor)
  assert.equal((await f.accounts.status(f.actor,'codex')).state,'ready')
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.login,undefined)
  assert.ok(!JSON.stringify(await f.store.read(f.actor,'codex')).includes('synthetic'))
  assert.equal(f.files.size,0)
 }finally{await f.db.destroy()}
})
test('two programs reuse the same account and persist rotated credentials before releasing private files',async()=>{
 const f=await fixture();try{
  await login(f)
  const first=f.receipt(),second=f.receipt(),sandbox={privateFiles:f.fileApi}
  const handle=await f.sessions().attach(f.actor,'codex',first,sandbox)
  assert.match(f.files.get(handle.processId).get('codex/auth.json').toString(),/synthetic-refresh-1/)
  await assert.rejects(f.sessions().attach(f.actor,'codex',second,sandbox),/busy/)
  f.files.get(handle.processId).set('codex/auth.json',Buffer.from(auth(2)))
  f.failRelease();await assert.rejects(f.sessions().collect(f.actor,'codex',first,sandbox),/transport lost/)
  const collected=await f.store.privateRead(f.actor,'codex')
  assert.equal(collected.state.use.phase,'collected');assert.match(collected.state.credentials.codexAuthJson,/synthetic-refresh-2/)
  const reads=f.events.filter(e=>e==='read').length
  await f.sessions().collect(f.actor,'codex',first,sandbox)
  assert.equal(f.events.filter(e=>e==='read').length,reads)
  const next=await f.sessions().attach(f.actor,'codex',second,sandbox)
  assert.match(f.files.get(next.processId).get('codex/auth.json').toString(),/synthetic-refresh-2/)
  assert.equal(f.events.filter(e=>e==='start').length,1)
 }finally{await f.db.destroy()}
})
test('signout waits for active execution collection and prevents new uses immediately',async()=>{
 const f=await fixture();try{
  await login(f);const receipt=f.receipt(),sandbox={privateFiles:f.fileApi}
  await f.sessions().attach(f.actor,'codex',receipt,sandbox)
  await f.accounts.signOut(f.actor,'codex',(await f.store.read(f.actor,'codex')).revision)
  assert.equal(await f.sessions().stopRequested(f.actor,'codex',receipt),true)
  await assert.rejects(f.accounts.reserve(f.actor,'codex',randomUUID()),/login_required/)
  await f.sessions().collect(f.actor,'codex',receipt,sandbox)
  assert.equal((await f.store.read(f.actor,'codex')).status,'signed_out')
  assert.deepEqual((await f.store.privateRead(f.actor,'codex')).state,{})
 }finally{await f.db.destroy()}
})
test('cancelled login cannot accept late results or launch again through observation',async()=>{
 const f=await fixture();try{
  await f.sessions().startLogin(f.actor,null);const row=await f.store.read(f.actor,'codex')
  await f.sessions().cancelLogin(f.actor,row.revision)
  assert.equal((await f.store.read(f.actor,'codex')).status,'signed_out')
  f.setState({state:'exited',exitCode:0});assert.equal(await f.sessions().observeLogin(f.actor),null)
  assert.equal(f.events.filter(e=>e==='start').length,1)
 }finally{await f.db.destroy()}
})
test('pre-launch failure reserves cleanup before releasing credentials, and recovery cannot attach it',async()=>{
 const f=await fixture();try{
  await login(f);const receipt=f.receipt(),sandbox={privateFiles:f.fileApi}
  const original=f.fileApi.writePrivateFile;f.fileApi.writePrivateFile=async()=>{throw Error('write failed')}
  await assert.rejects(f.sessions().attach(f.actor,'codex',receipt,sandbox),/write failed/)
  f.failRelease();await assert.rejects(f.sessions().abortUnstarted(f.actor,'codex',receipt,sandbox,'attach_failed'),/transport lost/)
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use.phase,'aborting')
  f.fileApi.writePrivateFile=original
  await assert.rejects(f.sessions().attach(f.actor,'codex',receipt,sandbox),/settling/)
  assert.equal(await f.sessions().abortUnstarted(f.actor,'codex',receipt,sandbox,'inspect'),true)
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use,undefined)
  assert.equal((await f.accounts.status(f.actor,'codex')).state,'ready')
 }finally{await f.db.destroy()}
})
test('the Runtime projects a full Invocation scope into the account owner for start, observation and cancellation',async()=>{
 const f=await fixture();try{
  await login(f);const receipt=f.receipt()
  const sandbox={privateFiles:f.fileApi,async prepare(){return receipt},async writeFile(){return{sha256:'fixture'}},
   async start(_receipt,_args,checkpoint){await checkpoint();return{state:'running'}},
   async inspect(){return{state:'running'}},async stop(){return{state:'exited',exitCode:143}}}
  const context={invocationId:receipt.invocationId,scope:{...f.actor,projectId:randomUUID(),workspaceId:randomUUID(),
   callerXpertId:randomUUID(),callerAgentKey:'coordinator',conversationId:randomUUID(),parentExecutionId:randomUUID()},
   capabilities:new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability,sandbox),async checkpoint(){}}
  const provider=()=>new LoopFactoryCodex(async()=>configSchema.parse({enabled:true}),f.sessions())
  const started=await provider().start({input:{prompt:'Bounded task'}},context)
  assert.equal(started.status,'running')
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use.invocationId,receipt.invocationId)
  assert.equal((await provider().inspect(started.handle,context)).status,'running')
  assert.equal((await provider().cancel(started.handle,context)).status,'cancelled')
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use,undefined)
  assert.equal((await f.accounts.status(f.actor,'codex')).state,'ready')
 }finally{await f.db.destroy()}
})

test('failed or cancelled additional login preserves the saved account and never changes the default',async()=>{
 const f=await fixture(),id=randomUUID();try{
  await login(f);const original=await f.store.privateRead(f.actor,'codex')
  await f.store.create(f.actor,'codex',id,'Second')
  f.setState({state:'running'});await f.sessions().startLogin(f.actor,1,id)
  const challenge=await f.sessions().observeLogin(f.actor,id);assert.equal(challenge.code,'ABCD-12345')
  assert.equal((await f.store.privateRead(f.actor,'codex',original.row.id)).row.protectedState,original.row.protectedState)
  const row=await f.store.read(f.actor,'codex',id);await f.sessions().cancelLogin(f.actor,row.revision,id)
  assert.equal((await f.store.read(f.actor,'codex',id)).status,'signed_out')
  assert.equal((await f.store.defaultSelection(f.actor,'codex')).accountId,original.row.id)
  assert.equal((await f.store.privateRead(f.actor,'codex',original.row.id)).row.protectedState,original.row.protectedState)
  await assert.rejects(f.sessions().startLogin(f.actor,original.row.revision,original.row.id),/already_ready/)
 }finally{await f.db.destroy()}
})

test('restart after a default switch collects rotated credentials from the original private process only',async()=>{
 const f=await fixture(),id=randomUUID();try{
  await login(f);const original=await f.store.read(f.actor,'codex'),receipt=f.receipt(),sandbox={privateFiles:f.fileApi}
  const first=await f.sessions().attach(f.actor,'codex',receipt,sandbox)
  await f.store.create(f.actor,'codex',id,'Second')
  f.setState({state:'running'});await f.sessions().startLogin(f.actor,1,id)
  const loginRow=await f.store.privateRead(f.actor,'codex',id)
  f.files.get(loginRow.state.login.privateFiles.processId).set('codex/auth.json',Buffer.from(auth(20)))
  f.setState({state:'exited',exitCode:0});await f.sessions().observeLogin(f.actor,id)
  const second=await f.store.privateRead(f.actor,'codex',id),pref=await f.store.defaultSelection(f.actor,'codex')
  await f.store.setDefault(f.actor,'codex',id,second.row.revision,pref.revision)
  f.files.get(first.processId).set('codex/auth.json',Buffer.from(auth(2)))
  await f.sessions().collect(f.actor,'codex',receipt,sandbox)
  assert.match((await f.store.privateRead(f.actor,'codex',original.id)).state.credentials.codexAuthJson,/synthetic-refresh-2/)
  assert.equal((await f.store.privateRead(f.actor,'codex',id)).state.credentials.codexAuthJson,second.state.credentials.codexAuthJson)
  const next=await f.sessions().attach(f.actor,'codex',f.receipt(),sandbox)
  assert.match(f.files.get(next.processId).get('codex/auth.json').toString(),/synthetic-refresh-20/)
  await f.sessions().collect(f.actor,'codex',receipt,sandbox)
  assert.ok(await f.store.forInvocation(f.actor,'codex',next.processId))
 }finally{await f.db.destroy()}
})

test('unknown-process cancellation needs the original quiescent attachment and preserves credentials',async()=>{
 const f=await fixture();try{
  await login(f);const receipt=f.receipt(),sandbox={privateFiles:f.fileApi}
  await f.sessions().attach(f.actor,'codex',receipt,sandbox)
  const read=f.fileApi.readPrivateFile
  f.fileApi.readPrivateFile=async()=>{throw Error('termination unconfirmed')}
  await assert.rejects(f.sessions().cancelQuiescent(f.actor,'codex',receipt,sandbox),/termination unconfirmed/)
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use.phase,'attached')
  f.fileApi.readPrivateFile=read;f.failRelease()
  await assert.rejects(f.sessions().cancelQuiescent(f.actor,'codex',receipt,sandbox),/transport lost/)
  assert.equal((await f.store.privateRead(f.actor,'codex')).state.use.phase,'collected')
  assert.equal(await f.sessions().cancelQuiescent(f.actor,'codex',receipt,sandbox),true)
  assert.equal((await f.accounts.status(f.actor,'codex')).state,'ready')
  assert.match((await f.store.privateRead(f.actor,'codex')).state.credentials.codexAuthJson,/synthetic-refresh-1/)
  assert.equal(await f.sessions().cancelQuiescent(f.actor,'codex',receipt,sandbox),false)
 }finally{await f.db.destroy()}
})

test('Claude preserves its own account pin across default changes, uncertain launch and passive recovery', async () => {
  const f = await fixture()
  try {
    await login(f)
    const { actor, accounts, store } = f
    const beforeCodex = await store.privateRead(actor,'codex')
    const original = randomUUID(), next = randomUUID(), receipt = f.receipt()
    for (const [id, label] of [[original, 'First'], [next, 'Second']]) {
      const row = await store.create(actor, 'claude', id, label)
      assert.equal(row.method, 'api_key')
      await accounts.configureKey(actor, 'claude', row.revision, 'synthetic-' + label, id)
    }
    const provider = () => new LoopFactoryClaude(async () => configSchema.parse({enabled:true,claudeEnabled:true}), f.sessions())
    const events = []
    const sandbox = { privateFiles: f.fileApi, async prepare() { return receipt },
      async writeFile(_receipt, name, bytes) {
        assert.equal(name, 'task.md')
        assert(!Buffer.from(bytes).toString().includes('synthetic-'))
      },
      async start(_receipt, _args, checkpoint) {
        await checkpoint()
        events.push('start')
        return {state:'unknown'}
      },
      async inspect() { events.push('inspect');return {state:'running'} },
      async stop() { events.push('stop');return {state:'exited',exitCode:143} }
    }
    const context = { invocationId:receipt.invocationId,scope:{...actor,projectId:randomUUID()},
      capabilities:new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability,sandbox),async checkpoint(){} }
    const { handle, status } = await provider().start({input:{prompt:'Bounded task'}},context)
    assert.equal(status,'unknown')
    assert.equal(handle.metadata.account.agent,'claude')
    const privateFiles = f.files.get(receipt.processId)
    assert.deepEqual([...privateFiles.keys()],['api-key'])
    assert.equal(privateFiles.get('api-key').toString(),'synthetic-First')
    assert(!JSON.stringify(handle).includes('synthetic-'))
    await store.setDefault(actor,'claude',next,2,1)
    assert.equal((await provider().start({previous:handle},context)).status,'running')
    assert.equal((await store.forInvocation(actor,'claude',receipt.invocationId)).row.id,original)
    await assert.rejects(accounts.configureKey(actor,'claude',null,'replace',original),/in_use/)
    const codex = new LoopFactoryCodex(async()=>configSchema.parse({enabled:true}),f.sessions())
    await assert.rejects(codex.inspect(handle,context),/provider_mismatch/)
    await assert.rejects(codex.cancel(handle,context),/provider_mismatch/)
    assert.throws(()=>codex.recoverDelivery(handle,{},context),/provider_mismatch/)
    await accounts.signOut(actor,'claude',(await store.read(actor,'claude',original)).revision,original)
    assert.equal((await provider().inspect(handle,context)).status,'cancelled')
    assert.deepEqual(events,['start','inspect','stop'])
    assert.equal(f.files.has(receipt.processId),false)
    assert.equal((await store.read(actor,'claude',original)).status,'signed_out')
    assert.equal((await store.read(actor,'claude')).id,next)
    assert.equal((await store.read(actor,'codex')).status,'ready')
    assert.deepEqual(await store.privateRead(actor,'codex'),beforeCodex)
  } finally { await f.db.destroy() }
})

test('Claude cannot fall back to a saved Codex device account',async()=>{
  const f=await fixture()
  try {
    await login(f)
    const sandbox={privateFiles:f.fileApi}
    const receipt=f.receipt()
    await assert.rejects(f.sessions().attach(f.actor,'claude',receipt,sandbox),/login_required/)
    assert.equal((await f.store.privateRead(f.actor,'codex')).state.use,undefined)
    assert.equal(f.files.has(receipt.processId),false)
    assert.equal(await f.sessions().ready(f.actor,'claude'),false)
  } finally { await f.db.destroy() }
})

function execution(f, sandbox, Provider = LoopFactoryCodex) {
  const receipt = f.receipt()
  const context = { invocationId: receipt.invocationId, scope: { ...f.actor, projectId: randomUUID() },
    capabilities: new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability, {
      privateFiles: f.fileApi, async prepare() { return receipt }, async writeFile() {}, ...sandbox
    }),
    async checkpoint({handle}) { context.saved = structuredClone(handle) } }
  const runtime = () => new Provider(async () => configSchema.parse({ enabled: true, claudeEnabled: true }), f.sessions())
  const start = () => runtime().start({input: {prompt: 'Check the original execution'}}, context)
  return { start, runtime, context, receipt }
}

for (const [agent, Provider] of [['codex', LoopFactoryCodex], ['claude', LoopFactoryClaude]]) {
  test(agent + ' keeps the account pinned after a thrown launch and waits for the original exit', async () => {
    const f = await fixture()
    try {
      if (agent === 'codex') await login(f)
      else await f.accounts.configureKey(f.actor, agent, null, 'synthetic-key')
      const original = await f.store.read(f.actor, agent)
      f.events.length = 0
      let launches = 0, observation = {state: 'unknown'}
      const { start, runtime, context, receipt } = execution(f, {
        async start(actual, args, checkpoint) {
          launches++
          await checkpoint()
          throw Error('transport failed after dispatch: synthetic-sensitive')
        },
        async inspect(actual) { assert.deepEqual(actual, receipt); return observation }
      }, Provider)
      const lost = await start()
      assert.equal(lost.status, 'unknown')
      assert.equal(lost.controlEvidence, undefined)
      assert.deepEqual(lost.handle, context.saved)
      assert.equal(lost.handle.metadata.codingToolId, agent)
      assert(!JSON.stringify(lost).includes('synthetic'))
      assert.deepEqual(f.events, ['private'])
      await assert.rejects(f.accounts.reserve(f.actor, agent, randomUUID()), /busy/)
      const pinned = await f.store.forInvocation(f.actor, agent, receipt.invocationId)
      assert.equal(pinned.row.id, original.id)
      assert.equal(pinned.state.use.phase, 'attached')
      for (const state of ['unknown', 'running']) {
        observation = {state}
        const result = await runtime().start({previous: context.saved}, context)
        assert.equal(result.status, state)
        assert.equal(result.controlEvidence, undefined)
        assert.deepEqual(await f.store.forInvocation(f.actor, agent, receipt.invocationId), pinned)
      }
      if (agent === 'codex') f.files.get(receipt.processId).set('codex/auth.json', Buffer.from(auth(42)))
      observation = {state: 'exited', exitCode: 9}
      const completed = await runtime().inspect(context.saved, context)
      assert.equal(completed.controlEvidence.outcome, 'failed')
      assert.match(completed.error, /exited with code 9/)
      assert.equal(launches, 1)
      assert.equal(f.events.filter(e => e === 'release').length, 1)
      const saved = await f.store.privateRead(f.actor, agent, original.id)
      assert.equal(saved.state.use, undefined)
      if (agent === 'codex') assert.match(saved.state.credentials.codexAuthJson, /synthetic-refresh-42/)
      assert.equal((await f.accounts.reserve(f.actor, agent, randomUUID())).accountId, original.id)
    } finally { await f.db.destroy() }
  })
}

test('an absent account reservation cannot confirm cancellation of a checkpointed invocation', async () => {
  const f = await fixture()
  try {
    let outcome = {state:'unknown'}, stops = 0
    const {context, receipt, runtime} = execution(f, {
      async stop(actual) { assert.deepEqual(actual, receipt); stops++; return outcome }
    })
    const handle = {runId: receipt.invocationId, sessionId: receipt.executionDirectory,
      metadata: {account: {version: 1, agent: 'codex'}, sandbox: receipt}}
    for (const [state, status] of [['unknown', 'unknown'], ['running', 'cancelling']]) {
      outcome = {state}
      const pending = await runtime().cancel(handle, context)
      assert.equal(pending.status, status)
      assert.equal(pending.controlEvidence, undefined)
    }
    outcome = {state:'not_started', reason:'cancelled'}
    assert.equal((await runtime().cancel(handle, context)).controlEvidence.outcome, 'cancelled')
    assert.equal(stops, 3)
    assert.deepEqual(f.events, [])
  } finally { await f.db.destroy() }
})

test('a rejected preparation for a busy account still settles only the new invocation', async () => {
  const f = await fixture()
  try {
    await login(f)
    const prior = f.receipt()
    await f.sessions().attach(f.actor, 'codex', prior, {privateFiles: f.fileApi})
    const saved = await f.store.privateRead(f.actor, 'codex')
    const attempt = execution(f, {})
    const result = await attempt.start()
    assert.equal(result.controlEvidence.outcome, 'failed')
    assert.equal(result.controlEvidence.subject.id, attempt.receipt.invocationId)
    assert.deepEqual(await f.store.privateRead(f.actor, 'codex'), saved)
    assert(f.files.has(prior.processId))
  } finally { await f.db.destroy() }
})

test('a different process or environment cannot collect or cancel the original attachment', async () => {
  const f = await fixture()
  try {
    await login(f)
    const {start, context, runtime} = execution(f, {
      async start() { return {state: 'unknown'} },
      async inspect() { f.events.push('inspect'); return {state:'exited', exitCode: 1} },
      async stop() { f.events.push('stop'); return {state:'unknown'} }
    })
    const { handle } = await start()
    const saved = await f.store.privateRead(f.actor, 'codex')
    f.events.length = 0
    for (const key of ['processId', 'environmentId']) {
      const foreign = structuredClone(handle)
      foreign.metadata.sandbox[key] = randomUUID()
      await assert.rejects(runtime().cancel(foreign, context), /process_mismatch/)
      await assert.rejects(runtime().inspect(foreign, context), /process_mismatch/)
    }
    assert.deepEqual(f.events, [])
    assert.deepEqual(await f.store.privateRead(f.actor, 'codex'), saved)
  } finally { await f.db.destroy() }
})

test('a mismatched private handle never receives credentials and is not released as our own', async () => {
  const f = await fixture()
  try {
    await login(f)
    f.events.length = 0
    const foreign = f.receipt()
    const {start} = execution(f, {privateFiles: {
      ...f.fileApi,
      async preparePrivateFiles() { return f.fileApi.preparePrivateFiles(foreign) }
    }})
    const result = await start()
    assert.equal(result.controlEvidence.outcome, 'failed')
    assert.deepEqual(f.events, ['private'])
    assert.equal(f.files.get(foreign.processId).size, 0)
    assert.equal((await f.store.privateRead(f.actor, 'codex')).state.use, undefined)
  } finally { await f.db.destroy() }
})

test('a stale release reply cannot clear a replacement attachment for the same invocation', async () => {
  const f = await fixture()
  try {
    await login(f)
    const receipt = f.receipt(), sandbox = {privateFiles: f.fileApi}
    const original = await f.sessions().attach(f.actor, 'codex', receipt, sandbox)
    const replacement = {...original, generation: 'new', attachmentId: randomUUID()}
    sandbox.privateFiles.releasePrivateFiles = async () => {
      const {row, state} = await f.store.forInvocation(f.actor, 'codex', receipt.invocationId)
      await f.store.write(f.actor, 'codex', row.revision, row,
        {...state, use: {...state.use, privateFiles: replacement}}, row.id)
    }
    await assert.rejects(f.sessions().collect(f.actor, 'codex', receipt, sandbox), /coding_account_changed/)
    const saved = await f.store.forInvocation(f.actor, 'codex', receipt.invocationId)
    assert.deepEqual(saved.state.use.privateFiles, replacement)
    await assert.rejects(f.accounts.reserve(f.actor, 'codex', randomUUID()), /busy/)
  } finally { await f.db.destroy() }
})
