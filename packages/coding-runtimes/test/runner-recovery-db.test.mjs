import 'reflect-metadata'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { DataSource, Table } from 'typeorm'
import { CodingAgentAccount, CodingAccountDefault } from '../dist/accounts/entity.js'
import { AccountCipher } from '../dist/accounts/cipher.js'
import { CodingAccountStore } from '../dist/accounts/store.js'
import { CodingAgentAccountService } from '../dist/accounts/service.js'
import { CodingAccountSessions } from '../dist/accounts/sessions.js'

const url = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
if (url && !/^\/xpert_pipeline_test_[a-z0-9_]+$/.test(new URL(url).pathname))
  throw new Error('Dedicated pipeline test database required')

test('independent workers race for one account and recover only its original private attachment', { skip: !url }, async t => {
  process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY = randomBytes(32).toString('base64')
  const schema = 'coding_recovery_' + randomBytes(10).toString('hex')
  const entities = [CodingAgentAccount, CodingAccountDefault]
  const db = await new DataSource({ type: 'postgres', url, schema, entities, installExtensions: false }).initialize()
  t.after(async () => {
    try { await db.query('DROP SCHEMA "' + schema + '" CASCADE') } finally { await db.destroy() }
  })
  await db.query('CREATE SCHEMA "' + schema + '"')
  const runner = db.createQueryRunner()
  try {
    for (const entity of entities) await runner.createTable(Table.create(db.getMetadata(entity), db.driver))
  } finally { await runner.release() }

  const actor = {tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID()}
  const worker = () => {
    const store = new CodingAccountStore(db.getRepository(CodingAgentAccount), new AccountCipher())
    const accounts = new CodingAgentAccountService(store)
    return { store, accounts, session: new CodingAccountSessions(store, accounts) }
  }
  const { accounts, store } = worker()
  await accounts.configureKey(actor, 'claude', null, 'synthetic-key')
  const row = await store.read(actor, 'claude')
  const receipts = Array.from({length: 8}, () => ({
    version: 1, invocationId: randomUUID(), processId: randomUUID(), environmentId: 'isolated',
    workspacePath: '/workspace', executionDirectory: '/workspace/' + randomUUID()
  }))
  let prepared = 0, writes = 0, released = 0
  const sandbox = {privateFiles: {
    async preparePrivateFiles({processId, environmentId}) {
      prepared++
      return {version: 1, processId, environmentId, generation: 'initial', attachmentId: randomUUID(), directory: '/private'}
    },
    async writePrivateFile() { writes++ },
    async readPrivateFile() { throw Error('Runner unavailable') },
    async releasePrivateFiles() { released++ }
  }}
  const attempts = await Promise.allSettled(receipts.map(r => worker().session.attach(actor, 'claude', r, sandbox)))
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1)
  for (const a of attempts) if (a.status === 'rejected') assert.match(a.reason.message, /coding_account_(busy|changed)/)
  assert.equal(prepared, 1)
  assert.equal(writes, 1)
  const receipt = receipts[attempts.findIndex(a => a.status === 'fulfilled')]
  const pin = await store.forInvocation(actor, 'claude', receipt.invocationId)
  assert.equal(pin.state.use.phase, 'attached')
  assert.equal(pin.state.use.privateFiles.processId, receipt.processId)
  await assert.rejects(worker().session.cancelQuiescent(actor, 'claude', receipt, sandbox), /Runner unavailable/)
  await assert.rejects(worker().accounts.reserve(actor, 'claude', randomUUID()), /busy/)
  for (const dimension of Object.keys(actor)) {
    const other = {...actor, [dimension]: randomUUID()}
    assert.equal(await worker().session.cancelQuiescent(other, 'claude', receipt, sandbox), false)
  }
  assert.equal(released, 0)
  assert.equal((await store.read(actor, 'claude')).revision, pin.row.revision)

  // Lose the release reply, switch defaults and sign out the original account before retrying.
  const second = await store.create(actor, 'claude', randomUUID(), 'Next')
  await accounts.configureKey(actor, 'claude', second.revision, 'synthetic-next', second.id)
  await store.setDefault(actor, 'claude', second.id, second.revision + 1, 1)
  sandbox.privateFiles.releasePrivateFiles = async handle => {
    assert.deepEqual(handle, pin.state.use.privateFiles)
    if (++released === 1) throw Error('release response lost')
  }
  await assert.rejects(worker().session.collect(actor, 'claude', receipt, sandbox), /response lost/)
  const collected = await store.forInvocation(actor, 'claude', receipt.invocationId)
  assert.equal(collected.state.use.phase, 'collected')
  await accounts.signOut(actor, 'claude', collected.row.revision, row.id)
  const next = await worker().accounts.reserve(actor, 'claude', randomUUID())
  assert.equal(next.accountId, second.id)
  await worker().session.collect(actor, 'claude', receipt, sandbox)
  assert.equal(released, 2)
  assert.equal((await store.read(actor, 'claude', row.id)).status, 'signed_out')
  assert.deepEqual((await store.privateRead(actor, 'claude', row.id)).state, {})
  assert.equal(await worker().session.cancelQuiescent(actor, 'claude', receipt, sandbox), false)
  assert.equal((await store.read(actor, 'claude')).revision, next.revision)
  assert.equal(released, 2)
})
