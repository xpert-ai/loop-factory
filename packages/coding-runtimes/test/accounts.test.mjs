import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { DataSource, getMetadataArgsStorage } from 'typeorm'
import { CodingAgentAccount, CodingAccountDefault } from '../dist/accounts/entity.js'
import { AccountCipher } from '../dist/accounts/cipher.js'
import { CodingAccountStore } from '../dist/accounts/store.js'
import { CodingAgentAccountService } from '../dist/accounts/service.js'
import { accountIdentity, accountAad } from '../dist/accounts/state.js'

// Use the actual entity/store against an isolated SQL engine, translating the date storage dialect only.
for (const column of getMetadataArgsStorage().columns.filter(item => item.target === CodingAgentAccount)) {
  if (column.options.type === 'timestamptz') column.options.type = 'datetime'
}
process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY = randomBytes(32).toString('base64')
const actor = () => ({ tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() })
async function fixture(database) {
  const db = await new DataSource({ type: 'sqljs', database, entities: [CodingAgentAccount, CodingAccountDefault], synchronize: !database }).initialize()
  // sql.js has one connection, unlike the production pool. Serialize transaction checkout,
  // while still exercising real INSERT uniqueness, CAS, commit and rollback in the database.
  const transaction = db.manager.transaction.bind(db.manager)
  let pending = Promise.resolve()
  db.manager.transaction = (...args) => {
    const result = pending.then(() => transaction(...args))
    pending = result.catch(() => {})
    return result
  }
  const cipher = new AccountCipher(), store = new CodingAccountStore(db.getRepository(CodingAgentAccount), cipher)
  return { db, cipher, store, service: new CodingAgentAccountService(store) }
}

test('authenticated encryption binds ciphertext to the exact account scope and rejects tampering', () => {
  const cipher = new AccountCipher(), a = actor(), value = 'synthetic-test-secret'
  const encrypted = cipher.seal(value, accountAad(a, 'codex'))
  assert.ok(!encrypted.includes(value))
  assert.equal(cipher.open(encrypted, accountAad(a, 'codex')), value)
  assert.throws(() => cipher.open(encrypted, accountAad({ ...a, userId: randomUUID() }, 'codex')), /decryption_failed/)
  const modified = JSON.parse(encrypted); modified.tag = randomBytes(16).toString('base64')
  assert.throws(() => cipher.open(JSON.stringify(modified), accountAad(a, 'codex')), /decryption_failed/)
})
test('account persists across fresh database/service instances while queries and DTOs omit credentials', async () => {
  const a = actor(), f = await fixture()
  try {
    await f.service.configureKey(a, 'codex', null, 'synthetic-key-for-test')
    const row = await f.store.read(a, 'codex')
    assert.equal(row.protectedState, undefined)
    assert.ok(!JSON.stringify(await f.service.status(a,'codex')).includes('synthetic-key-for-test'))
    const bytes = f.db.driver.export()
    assert.ok(!Buffer.from(bytes).includes(Buffer.from('synthetic-key-for-test')))
    const restored = await fixture(bytes)
    try {
      assert.equal((await restored.service.status(a,'codex')).state, 'ready')
      assert.equal((await restored.store.privateRead(a,'codex')).state.credentials.apiKey, 'synthetic-key-for-test')
      for (const changed of [{ ...a, userId:randomUUID() }, { ...a, tenantId:randomUUID() }, { ...a, organizationId:randomUUID() }]) {
        assert.equal(await restored.store.read(changed,'codex'), null)
        assert.notEqual(accountIdentity(changed,'codex'), row.id)
      }
    } finally { await restored.db.destroy() }
  } finally { await f.db.destroy() }
})
test('concurrent first writes and stale updates cannot overwrite the winning account', async () => {
  const a=actor(),f=await fixture()
  try {
    const writes = await Promise.allSettled(['first-test-key','second-test-key'].map(key=>f.service.configureKey(a,'codex',null,key)))
    assert.equal(writes.filter(result=>result.status==='fulfilled').length,1)
    const saved=await f.store.privateRead(a,'codex')
    await assert.rejects(f.service.configureKey(a,'codex',null,'stale-test-key'),/changed/)
    assert.deepEqual((await f.store.privateRead(a,'codex')).state,saved.state)
  } finally {await f.db.destroy()}
})
test('one login supplies multiple invocations; durable reservation excludes concurrent refresh and survives restart',async()=>{
  const a=actor(),f=await fixture(), first=randomUUID(), second=randomUUID()
  try {
    const attempt=await f.service.beginLogin(a,'codex',null)
    assert.deepEqual(await f.service.beginLogin(a,'codex',null),attempt)
    await f.service.completeLogin(a,'codex',attempt.attemptId,{'auth.json':'synthetic-auth-v1'},'test identity')
    const reserved=await f.service.reserve(a,'codex',first)
    await assert.rejects(f.service.reserve(a,'codex',second),/busy/)
    const serviceAfterRestart=new CodingAgentAccountService(new CodingAccountStore(f.db.getRepository(CodingAgentAccount),new AccountCipher()))
    const original=await serviceAfterRestart.reserve(a,'codex',first)
    assert.equal(original.revision,reserved.revision)
    await assert.rejects(serviceAfterRestart.reserve(a,'codex',second),/busy/)
    await assert.rejects(serviceAfterRestart.release(a,'codex',first,reserved.revision,{'auth.json':'synthetic-auth-v2'},false),/unsettled/)
    await serviceAfterRestart.release(a,'codex',first,reserved.revision,{'auth.json':'synthetic-auth-v2'},true)
    const next=await serviceAfterRestart.reserve(a,'codex',second)
    assert.equal(next.state.credentials['auth.json'],'synthetic-auth-v2')
    await assert.rejects(serviceAfterRestart.release(a,'codex',first,reserved.revision,{'auth.json':'stale-auth'},true),/changed/)
  } finally {await f.db.destroy()}
})
test('task completion preserves the account; signout prevents later use and invalidates old login results',async()=>{
  const a=actor(),f=await fixture(),id=randomUUID()
  try {
    const login=await f.service.beginLogin(a,'codex',null)
    await f.service.completeLogin(a,'codex',login.attemptId,{'auth.json':'fixture-auth'},null)
    const use=await f.service.reserve(a,'codex',id)
    await f.service.release(a,'codex',id,use.revision,use.state.credentials,true)
    assert.equal((await f.service.status(a,'codex')).state,'ready')
    await f.service.signOut(a,'codex',(await f.store.read(a,'codex')).revision)
    assert.equal((await f.service.status(a,'codex')).state,'signed_out')
    await assert.rejects(f.service.reserve(a,'codex',randomUUID()),/login_required/)
    await assert.rejects(f.service.completeLogin(a,'codex',login.attemptId,{'auth.json':'late'},null),/superseded/)
  } finally {await f.db.destroy()}
})
test('a new login cannot discard a collected login awaiting private-file cleanup',async()=>{
  const a=actor(),f=await fixture()
  try {
    const login=await f.service.beginLogin(a,'codex',null)
    await f.service.completeLogin(a,'codex',login.attemptId,{codexAuthJson:'synthetic-auth'},null,true)
    const pending=await f.store.privateRead(a,'codex')
    await assert.rejects(f.service.beginLogin(a,'codex',pending.row.revision),/in_use/)
    assert.deepEqual((await f.store.privateRead(a,'codex')).state,pending.state)
  } finally {await f.db.destroy()}
})

test('new accounts preserve other accounts’ ciphertext and scope; default switching is revisioned and durable',async()=>{
 const a=actor(),f=await fixture(),id=randomUUID()
 try{
  await f.service.configureKey(a,'codex',null,'original-secret')
  const original=await f.store.privateRead(a,'codex'), bytes=original.row.protectedState
  await f.store.create(a,'codex',id,'Second account')
  await f.store.create(a,'codex',id,'Second account')
  assert.equal((await f.store.list(a,'codex')).length,2)
  assert.equal((await f.store.privateRead(a,'codex',original.row.id)).row.protectedState,bytes)
  assert.equal((await f.store.defaultSelection(a,'codex')).accountId,original.row.id)
  let second=await f.store.read(a,'codex',id)
  await assert.rejects(f.store.setDefault(a,'codex',id,second.revision,1),/login_required/)
  await f.service.configureKey(a,'codex',second.revision,'second-secret',id)
  second=await f.store.read(a,'codex',id)
  const pref=await f.store.defaultSelection(a,'codex')
  await f.store.setDefault(a,'codex',id,second.revision,pref.revision)
  await assert.rejects(f.store.setDefault(a,'codex',original.row.id,original.row.revision,pref.revision),/changed/)
  await assert.rejects(f.store.setDefault({...a,userId:randomUUID()},'codex',id,second.revision,null),/changed/)
  await assert.rejects(f.service.configureKey({...a,organizationId:randomUUID()},'codex',second.revision,'foreign-secret',id),/changed/)
  assert.throws(()=>f.cipher.open(bytes,accountAad(a,'codex',id)),/decryption_failed/)
  const restored=await fixture(f.db.driver.export())
  try{assert.equal((await restored.store.defaultSelection(a,'codex')).accountId,id)
   assert.equal((await restored.store.privateRead(a,'codex')).state.credentials.apiKey,'second-secret')
   assert.equal((await restored.store.privateRead(a,'codex',original.row.id)).state.credentials.apiKey,'original-secret')
  }finally{await restored.db.destroy()}
 }finally{await f.db.destroy()}
})

test('a default switch pins active invocations to their own accounts and isolates refresh and signout',async()=>{
 const a=actor(),f=await fixture(),id=randomUUID(),first=randomUUID(),second=randomUUID()
 try{
  await f.service.configureKey(a,'codex',null,'original-secret')
  const original=await f.service.reserve(a,'codex',first)
  await f.store.create(a,'codex',id,'Second')
  await f.service.configureKey(a,'codex',1,'second-secret',id)
  const row=await f.store.read(a,'codex',id),pref=await f.store.defaultSelection(a,'codex')
  await f.store.setDefault(a,'codex',id,row.revision,pref.revision)
  assert.equal((await f.service.reserve(a,'codex',first)).accountId,original.accountId)
  const fresh=await f.service.reserve(a,'codex',second)
  assert.equal(fresh.accountId,id)
  await f.service.release(a,'codex',first,original.revision,{apiKey:'original-refreshed'},true)
  assert.equal((await f.store.privateRead(a,'codex',original.accountId)).state.credentials.apiKey,'original-refreshed')
  assert.equal((await f.store.forInvocation(a,'codex',second)).state.credentials.apiKey,'second-secret')
  await assert.rejects(f.service.release(a,'codex',first,original.revision,{apiKey:'late'},true),/changed/)
  await f.service.signOut(a,'codex',(await f.store.read(a,'codex',original.accountId)).revision,original.accountId)
  assert.equal((await f.store.read(a,'codex',id)).status,'ready')
 }finally{await f.db.destroy()}
})
