import 'reflect-metadata'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { DataSource, getMetadataArgsStorage } from 'typeorm'
import { AgentSandboxProcessCapability, DefaultRuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { CodingAgentAccount, CodingAccountDefault } from '../../dist/accounts/entity.js'
import { AccountCipher } from '../../dist/accounts/cipher.js'
import { CodingAccountStore } from '../../dist/accounts/store.js'
import { CodingAgentAccountService } from '../../dist/accounts/service.js'
import { CodingAccountSessions } from '../../dist/accounts/sessions.js'
import { LoopFactoryClaude } from '../../dist/claude.js'
import { configSchema } from '../../dist/config.js'
import { CodingOutputDelivery } from '../../dist/delivery.js'
import { withRunner } from './sandbox.mjs'

for (const column of getMetadataArgsStorage().columns.filter(c => c.target === CodingAgentAccount)) {
  if (column.options.type === 'timestamptz') column.options.type = 'datetime'
}
process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY = randomBytes(32).toString('base64')
const db = await new DataSource({ type: 'sqljs', entities: [CodingAgentAccount, CodingAccountDefault], synchronize: true }).initialize()
const actor = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }
const scope = { ...actor, projectId: randomUUID() }
const config = async () => configSchema.parse({ enabled: true, claudeEnabled: true, timeoutSeconds: 60, claudeModel: 'claude-sonnet-4-6' })
const store = new CodingAccountStore(db.getRepository(CodingAgentAccount), new AccountCipher())
const accounts = new CodingAgentAccountService(store)
const provider = () => {
  const capabilities = new DefaultRuntimeCapabilityRegistry()
  return new LoopFactoryClaude(config, new CodingAccountSessions(store, accounts, capabilities, config),
    new CodingOutputDelivery(capabilities))
}

async function exercise(createSandbox, mode) {
  const invocationId = randomUUID()
  const deployment = await provider().resolveManagedDeployment('claude-sandbox', scope)
  const sandbox = createSandbox(invocationId, deployment, mode)
  let checkpoint
  const context = { invocationId, scope,
    capabilities: new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability, sandbox),
    async checkpoint(observation) { checkpoint = JSON.parse(JSON.stringify(observation.handle)) } }
  const delivery = { mode: 'none', reportPath: 'report.md' }
  const started = await provider().start({ input: { prompt: 'Write the required files. literal $(exit 85)', delivery } }, context)
  assert.equal(started.status, 'unknown', started.error)
  assert.equal(sandbox.launches, 1)
  assert.deepEqual(started.handle, checkpoint)
  assert(!JSON.stringify(checkpoint).includes('synthetic-claude-test'))
  const recovered = provider()
  let observation = await recovered.start({ previous: checkpoint }, context)
  const deadline = Date.now() + 70000
  while (observation.status === 'running' || observation.status === 'cancelling') {
    assert(Date.now() < deadline, 'Timed out observing Claude')
    await delay(300)
    if (mode === 'cancel') {
      try { await sandbox.readFile(checkpoint.metadata.sandbox, 'connected', 10) }
      catch (error) {
        if (error.code !== 'ENOENT') throw error
        observation = await recovered.inspect(checkpoint, context)
        continue
      }
      observation = await recovered.cancel(checkpoint, context)
    } else {
      observation = await recovered.inspect(checkpoint, context)
    }
  }
  assert.equal(observation.controlEvidence?.state, 'settled', observation.error)
  if (mode === 'cancel') {
    assert.equal(observation.status, 'cancelled', observation.error)
  } else if (mode === 'missing') {
    assert.equal(observation.status, 'failed')
    assert.match(observation.error, /exited with code 0.*report.md.*ENOENT/)
  } else {
    assert.equal(observation.status, 'succeeded', observation.error)
    assert.equal(observation.result.data.invocationId, invocationId)
    assert.equal(observation.result.data.acceptance, 'agent-report-only')
    assert.equal(observation.result.data.decision, 'completed')
    assert.equal(observation.result.text, 'CLI handoff')
    assert.equal(observation.result.report.status, 'completed')
    assert.equal(observation.result.report.sha256, createHash('sha256').update('CLI handoff').digest('hex'))
    const result = { ...observation.result, report: undefined, text: undefined }
    const replayedReport = await provider().recoverDelivery(checkpoint, { delivery, result }, context)
    assert.deepEqual(replayedReport.report, observation.result.report)
    assert.equal(replayedReport.text, observation.result.text)
    const artifacts = observation.result.data.artifacts
    assert.deepEqual(artifacts.map(file => file.path), ['report.md', 'result.json', 'check.txt'])
    assert.equal(artifacts[2].sha256, createHash('sha256').update('verified').digest('hex'))
  }
  sandbox.verifyStopped()
  assert.equal((await store.read(actor, 'claude')).status, 'ready')
  assert.equal((await store.privateRead(actor, 'claude')).state.use, undefined)
  console.log('PASS Claude / NsJail', mode, 'observed', observation.status, 'one launch, account released')
}

try {
  const row = await store.create(actor, 'claude', randomUUID(), 'Local fixture')
  await accounts.configureKey(actor, 'claude', row.revision, 'synthetic-claude-test', row.id)
  await withRunner(process.env.LOOPFACTORY_NSJAIL_IMAGE, async createSandbox => {
    for (const mode of ['cancel', 'missing', 'deliver']) await exercise(createSandbox, mode)
  })
} finally {
  await db.destroy()
}
