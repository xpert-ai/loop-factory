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
import { artifactStore } from '../fixtures/artifacts.mjs'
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
const storage = artifactStore()
const provider = () => {
  const { capabilities } = storage
  return new LoopFactoryClaude(config, new CodingAccountSessions(store, accounts, capabilities, config),
    new CodingOutputDelivery(capabilities))
}

async function exercise(createSandbox, mode, remove) {
  const invocationId = randomUUID()
  const deployment = await provider().resolveManagedDeployment('claude-sandbox', scope)
  const sandbox = createSandbox(invocationId, deployment, mode)
  let checkpoint
  const context = { invocationId, scope,
    capabilities: new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability, sandbox),
    async checkpoint(observation) { checkpoint = JSON.parse(JSON.stringify(observation.handle)) } }
  const delivery = mode === 'deliver' ? { mode: 'files', paths: ['check.txt', 'bundle.txt'], reportPath: 'report.md' }
    : { mode: 'none', reportPath: 'report.md' }
  if (mode === 'deliver') storage.lost()
  const started = await provider().start({ input: { prompt: 'Write the required files. literal $(exit 85)', delivery } }, context)
  assert.equal(started.status, 'unknown', started.error)
  assert.equal(sandbox.launches, 1)
  assert.equal(started.controlEvidence, undefined)
  const pin = await store.forInvocation(actor, 'claude', invocationId)
  assert.equal(pin.state.use.phase, 'attached')
  await assert.rejects(accounts.reserve(actor, 'claude', randomUUID()), /coding_account_busy/)
  assert.deepEqual(started.handle, checkpoint)
  assert(!JSON.stringify(checkpoint).includes('synthetic-claude-test'))
  const recovered = provider()
  let observation = await recovered.start({ previous: checkpoint }, context)
  const deadline = Date.now() + 70000
  while (observation.status === 'running' || observation.status === 'cancelling') {
    assert(Date.now() < deadline, 'Timed out observing Claude')
    await delay(300)
    if (mode === 'cancel' || mode === 'loss') {
      try { await sandbox.readFile(checkpoint.metadata.sandbox, 'connected', 10) }
      catch (error) {
        if (error.code !== 'ENOENT') throw error
        observation = await recovered.inspect(checkpoint, context)
        continue
      }
      if (mode === 'loss') {
        remove()
        await assert.rejects(sandbox.privateFiles.readPrivateFile(pin.state.use.privateFiles, 'api-key', 1024), /HTTP 404/)
        for (const attempt of ['inspect', 'cancel', 'cancel']) {
          const result = await provider()[attempt](checkpoint, context)
          assert.equal(result.status, 'unknown')
          assert.equal(result.controlEvidence, undefined)
          assert.equal((await store.forInvocation(actor, 'claude', invocationId)).row.revision, pin.row.revision)
        }
        await assert.rejects(accounts.reserve(actor, 'claude', randomUUID()), /coding_account_busy/)
        assert.equal(sandbox.launches, 1)
        assert.equal(sandbox.releases, 0)
        console.log('PASS original runtime removed during CLI request, no replay, account remains pinned')
        return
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
    // Only the first immutable version made it to the synthetic store. Keep the original
    // result as the host would, then edit the real sandbox files before a passive retry.
    assert.equal(observation.result.export.error, 'artifact_commit_unavailable')
    assert.equal(storage.versions.size, 1)
    const [first] = storage.versions.values()
    assert.equal(first.fileName, 'bundle.txt')
    const saved = JSON.parse(JSON.stringify(observation.result))
    const recover = () => provider().recoverDelivery(checkpoint, { delivery, result: saved }, context)
    sandbox.replace('check.txt', 'modified')
    assert.equal((await recover()).export.error, 'delivery_source_changed')
    assert.equal(storage.versions.size, 1)
    sandbox.replace('check.txt', 'verified')
    const restored = await recover()
    assert.equal(restored.export.status, 'completed')
    assert.equal(storage.versions.size, 3)
    assert.equal(restored.artifacts.find(a => a.name === 'bundle.txt').versionId, first.id)
    for (const artifact of restored.artifacts) {
      const version = storage.versions.get(artifact.id)
      const proof = saved.data.deliveryFiles.find(file => file.path === artifact.name)
      assert.equal(version.sha256, proof.sha256)
      assert.equal(version.size, proof.bytes)
    }
    console.log('PASS real sandbox mutation rejected, original files recovered in synthetic Artifact store')
    const result = { ...saved, ...restored, report: undefined, text: undefined }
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
  await withRunner(process.env.LOOPFACTORY_NSJAIL_IMAGE, async (createSandbox, remove) => {
    for (const mode of ['cancel', 'missing', 'deliver']) await exercise(createSandbox, mode)
    // Destructive only to this disposable runtime. Keep the unresolved pin until its in-memory DB is discarded.
    await exercise(createSandbox, 'loss', remove)
  })
} finally {
  await db.destroy()
}
