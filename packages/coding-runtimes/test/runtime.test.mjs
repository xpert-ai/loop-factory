import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { ForbiddenException } from '@nestjs/common'
import { SandboxTerminalErrorCode } from '@xpert-ai/contracts'
import { DefaultRuntimeCapabilityRegistry, AgentSandboxProcessCapability } from '@xpert-ai/plugin-sdk'
import { LoopFactoryClaude } from '../dist/claude.js'
import { LoopFactoryCodex } from '../dist/codex.js'
import { configSchema } from '../dist/config.js'
import { handleFor, taskFile } from '../dist/handoff.js'

import { CodingOutputDelivery } from '../dist/delivery.js'

function fixture(Provider = LoopFactoryCodex, useDelivery = false) {
  const id = randomUUID(), calls = [], files = new Map()
  const receipt = { version: 1, invocationId: id, processId: id, environmentId: 'sandbox-instance',
    workspacePath: '/workspace', executionDirectory: `/workspace/.agent-invocations/${id}` }
  let state = { state: 'running' }
  const sandbox = {
    async prepare() { calls.push('prepare'); return receipt },
    async writeFile(_receipt, path, bytes) { calls.push('write'); if (files.has(path)) throw Error('exists'); files.set(path, bytes); return { sha256: 'input' } },
    async readFile(_receipt, path) { if (!files.has(path)) throw Object.assign(Error('missing'), { code: 'ENOENT' }); const buffer = files.get(path); return { buffer, sha256: createHash('sha256').update(buffer).digest('hex') } },
    async start(_receipt, args, checkpoint) { await checkpoint(); calls.push('start'); assert.deepEqual(args, [receipt.executionDirectory + '/task.md', receipt.executionDirectory, '/private']); return state },
    async inspect() { calls.push('inspect'); return state },
    async stop() { calls.push('stop'); return state }
  }
  const context = { invocationId: id, scope: { projectId: randomUUID() },
    capabilities: new DefaultRuntimeCapabilityRegistry().register(AgentSandboxProcessCapability, sandbox),
    async checkpoint() { calls.push('checkpoint') } }
  const deliveries = []
  const delivery = { async collect(handle, request, context) {
    deliveries.push({handle,request,context})
    return {text:request.result.text,export:{mode:'files',status:'completed'},artifacts:[{id:'committed',versionId:'immutable',name:'implement.md'}]}
  } }
  const provider = new Provider(async () => configSchema.parse({ enabled: true, claudeEnabled: true, model: 'test-model' }), {attach:async()=>({directory:'/private'}),stopRequested:async()=>false,collect:async()=>undefined,abortUnstarted:async()=>false}, useDelivery ? new CodingOutputDelivery(context.capabilities) : delivery)
  const request = { operationId: id, target: {}, input: { prompt: 'Implement the bounded task.' } }
  return { provider, context, request, receipt, calls, files, deliveries, state: (next) => { state = next } }
}

test('handoff describes the actual project and delivery roots without assuming a mount prefix', () => {
  const f = fixture()
  const receipt = { ...f.receipt, workspacePath: '/mounted/project-alpha',
    executionDirectory: '/mounted/project-alpha/.agent-invocations/execution-alpha' }
  const text = taskFile('Read .agent-project/runs/example/implement/index.js', receipt,
    { mode: 'files', paths: ['verification-report.md'] })
  assert.ok(text.includes(`Resolve every Project-relative path from ${receipt.workspacePath}`))
  assert.ok(text.includes(`evidence paths from ${receipt.executionDirectory}`))
  assert.ok(text.includes('Artifact export does not copy files to Project stage paths'))
  assert.ok(!text.includes('/workspace'))
  assert.ok(text.includes(`${receipt.executionDirectory}/report.md`))
  const custom = taskFile('Implement', receipt, { mode: 'files', paths: ['candidate.json'], reportPath: 'qa/summary.md' })
  assert.ok(custom.includes(`${receipt.executionDirectory}/qa/summary.md`))
  assert.ok(custom.includes('"evidence":["qa/summary.md"]'))
})

test('provider resolves only an explicitly configured project sandbox deployment', async () => {
  const f = fixture()
  assert.equal(f.provider.capabilities.recovery, 'session')
  assert.equal(f.provider.capabilities.background, true)
  assert.equal(f.provider.capabilities.completionEvidence, 1)
  assert.equal(await f.provider.resolveManagedDeployment('codex-sandbox', {}), undefined)
  const deployment = await f.provider.resolveManagedDeployment('codex-sandbox', f.context.scope)
  assert.equal(deployment.type, 'sandbox')
  assert.equal(deployment.environment.CODEX_API_KEY, undefined)
  assert.equal(deployment.args.at(-1), 'test-model')
  const disabled = new LoopFactoryCodex(async () => configSchema.parse({}))
  assert.equal(await disabled.resolveManagedDeployment('codex-sandbox', f.context.scope), undefined)
})
test('account login stays in the sandbox and never injects the API key configuration', async () => {
  const f = fixture()
  const provider = new LoopFactoryCodex(async () => configSchema.parse({ enabled: true,
     }))
  const deployment = await provider.resolveManagedDeployment('codex-sandbox', f.context.scope)
  assert.equal(deployment.environment.LOOPFACTORY_AUTHENTICATION, undefined)
  assert.equal(deployment.environment.CODEX_API_KEY, undefined)
  assert.match(deployment.args[1], /mktemp -d \/tmp\/loopfactory-home/)
  assert.doesNotMatch(deployment.args[1], /login --device-auth/)
  assert.doesNotMatch(deployment.args[1], /HOME="\$4/)
})
test('writes the input file and checkpoints before launching; recovery only observes', async () => {
  const f = fixture(), started = await f.provider.start(f.request, f.context)
  assert.deepEqual(f.calls, ['prepare', 'write', 'checkpoint', 'checkpoint', 'start', 'inspect'])
  assert.equal(started.status, 'running')
  assert.equal(started.handle.metadata.codingToolId, 'codex')
  assert.equal(Buffer.from(f.files.get('task.md')).toString(), taskFile(f.request.input.prompt, f.receipt))
  f.calls.length = 0
  await f.provider.start({ ...f.request, previous: started.handle }, f.context)
  assert.deepEqual(f.calls, ['inspect'])
})
test('an unknown launch stays unknown and a foreign handle cannot inspect it', async () => {
  const f = fixture(); f.state({ state: 'unknown' })
  assert.equal((await f.provider.start(f.request, f.context)).status, 'unknown')
  await assert.rejects(f.provider.inspect(handleFor({ ...f.receipt, invocationId: randomUUID() }), f.context), /does not belong/)
})
test('a zero exit requires an invocation-bound result file and preserves the Agent decision', async () => {
  const f = fixture(); f.state({ state: 'exited', exitCode: 0 })
  f.files.set('report.md', Buffer.from('Tests could not run.'))
  assert.equal((await f.provider.inspect(handleFor(f.receipt), f.context)).status, 'failed')
  const report = { schemaVersion: 1, invocationId: f.receipt.invocationId, decision: 'blocked', summary: 'Missing dependency', evidence: [] }
  f.files.set('result.json', Buffer.from(JSON.stringify(report)))
  const observation = await f.provider.inspect(handleFor(f.receipt), f.context)
  assert.equal(observation.status, 'succeeded')
  assert.equal(observation.result.data.decision, 'blocked')
  assert.equal(observation.result.data.acceptance, 'agent-report-only')
  assert.equal(observation.result.data.artifacts[0].path, 'report.md')
  f.files.set('result.json', Buffer.from(JSON.stringify({ ...report, invocationId: randomUUID() })))
  assert.match((await f.provider.inspect(handleFor(f.receipt), f.context)).error, /different invocation/)
})
test('only reports completed handoffs when referenced evidence exists within the handoff directory', async () => {
  const f = fixture(); f.state({ state: 'exited', exitCode: 0 })
  f.files.set('report.md', Buffer.from('Checked the change.'))
  const result = { schemaVersion: 1, invocationId: f.receipt.invocationId, decision: 'completed', summary: 'Done', evidence: ['tests.txt'] }
  f.files.set('result.json', Buffer.from(JSON.stringify(result)))
  assert.equal((await f.provider.inspect(handleFor(f.receipt), f.context)).status, 'failed')
  f.files.set('tests.txt', Buffer.from('1 passed'))
  const observed = await f.provider.inspect(handleFor(f.receipt), f.context)
  assert.equal(observed.result.data.artifacts[2].sha256, createHash('sha256').update('1 passed').digest('hex'))
  f.files.set('result.json', Buffer.from(JSON.stringify({ ...result, evidence: ['../another-task/secret'] })))
  assert.match((await f.provider.inspect(handleFor(f.receipt), f.context)).error, /relative/)
})
test('cancel is confirmed only after sandbox process termination', async () => {
  const f = fixture(), handle = handleFor(f.receipt)
  assert.equal((await f.provider.cancel(handle, f.context)).status, 'cancelling')
  f.state({ state: 'unknown' }); assert.equal((await f.provider.cancel(handle, f.context)).status, 'unknown')
  f.state({ state: 'exited', exitCode: 143 })
  const stopped = await f.provider.cancel(handle, f.context)
  assert.equal(stopped.status, 'cancelled')
  assert.equal(stopped.controlEvidence.subject.id, f.context.invocationId)
  assert.equal(stopped.controlEvidence.sessionId, handle.sessionId)
  assert.equal(stopped.controlEvidence.runId, handle.runId)
  assert.equal(stopped.controlEvidence.outcome, 'cancelled')
  assert.equal(stopped.controlEvidence.state, 'settled')
})
test('missing sandbox capability returns a settled rejection without launching or touching the account', async () => {
  const f = fixture(); f.context.capabilities = new DefaultRuntimeCapabilityRegistry()
  f.provider.accounts.attach = async () => { assert.fail('Account must not be acquired for a rejected launch') }
  const rejected = await f.provider.start(f.request, f.context)
  assert.equal(rejected.status, 'failed')
  assert.match(rejected.error, /did not start.*binding/)
  assert.equal(rejected.controlEvidence.state, 'settled')
  assert.equal(rejected.controlEvidence.outcome, 'failed')
  assert.equal(rejected.controlEvidence.subject.id, f.context.invocationId)
  assert.equal(rejected.handle.metadata.sandbox, undefined)
  assert.equal((await f.provider.inspect(rejected.handle, f.context)).status, 'failed')
  assert.equal((await f.provider.cancel(rejected.handle, f.context)).status, 'cancelled')
  // Restoring capabilities must never turn inspection/recovery into a new launch.
  f.context.capabilities = fixture().context.capabilities
  assert.equal((await f.provider.start({ ...f.request, previous: rejected.handle }, f.context)).status, 'failed')
  await assert.rejects(f.provider.inspect(rejected.handle, { ...f.context, invocationId: randomUUID() }), /does not belong/)
  assert.deepEqual(f.calls, [])
})

test('an explicitly disabled conversation sandbox settles before account attachment and never replays', async () => {
  const f = fixture()
  const sandbox = f.context.capabilities.get(AgentSandboxProcessCapability)
  sandbox.prepare = async () => {
    f.calls.push('prepare')
    throw new ForbiddenException({ code: SandboxTerminalErrorCode.SandboxDisabled, message: 'Sandbox is not enabled for this conversation' })
  }
  f.provider.accounts.attach = async () => { f.calls.push('attach') }
  const result = await f.provider.start(f.request, f.context)
  assert.equal(result.status, 'failed')
  assert.match(result.error, /Sandbox is not enabled for this conversation/)
  assert.equal(result.controlEvidence.state, 'settled')
  assert.equal(result.controlEvidence.outcome, 'failed')
  assert.equal(result.controlEvidence.subject.id, f.context.invocationId)
  assert.equal(result.controlEvidence.receiptKey, `admission:${f.context.invocationId}:sandbox_disabled`)
  assert.equal(result.handle.metadata.sandbox, undefined)
  const recovered = await f.provider.start({ ...f.request, previous: result.handle }, f.context)
  assert.equal(recovered.error, result.error)
  assert.equal((await f.provider.cancel(result.handle, f.context)).status, 'cancelled')
  assert.deepEqual(f.calls, ['prepare'])
})

test('ambiguous preparation errors and post-prepare failures are never turned into admission receipts', async () => {
  for (const error of [new Error('connection lost'), new ForbiddenException('sandbox_disabled'),
    new ForbiddenException({ code: SandboxTerminalErrorCode.ProviderUnavailable })]) {
    const f = fixture()
    f.context.capabilities.get(AgentSandboxProcessCapability).prepare = async () => { throw error }
    await assert.rejects(f.provider.start(f.request, f.context), e => e === error)
  }
  const f = fixture()
  f.context.capabilities.get(AgentSandboxProcessCapability).start = async () => {
    throw new ForbiddenException({ code: SandboxTerminalErrorCode.SandboxDisabled })
  }
  const launch = await f.provider.start(f.request, f.context)
  assert.equal(launch.status, 'unknown')
  assert.equal(launch.controlEvidence, undefined)
})

test('only an explicit credential-free proxy is forwarded to the sandbox deployment', async () => {
  const f = fixture(), proxyUrl = 'http://host.docker.internal:7890'
  const provider = new LoopFactoryCodex(async () => configSchema.parse({ enabled: true,
    proxyUrl }))
  const deployment = await provider.resolveManagedDeployment('codex-sandbox', f.context.scope)
  for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy'])
    assert.equal(deployment.environment[key], proxyUrl)
  assert.equal((await f.provider.resolveManagedDeployment('codex-sandbox', f.context.scope)).environment.HTTPS_PROXY, undefined)
  for (const invalid of ['file:///tmp/proxy', 'http://user:password@proxy:7890', 'http://proxy/path', 'http://proxy?token=secret'])
    assert.equal(configSchema.safeParse({ proxyUrl: invalid }).success, false)
})

test('terminated invalid handoffs fail with evidence, while infrastructure errors are not disguised', async () => {
  const f = fixture(); f.state({ state: 'exited', exitCode: 0 })
  const missing = await f.provider.inspect(handleFor(f.receipt), f.context)
  assert.equal(missing.status, 'failed')
  assert.match(missing.error, /report.md.*ENOENT/)
  assert.equal(missing.controlEvidence.outcome, 'failed')
  f.files.set('report.md', Buffer.from('Report'))
  f.files.set('result.json', Buffer.from('{'))
  const invalid = await f.provider.inspect(handleFor(f.receipt), f.context)
  assert.equal(invalid.status, 'failed'); assert.match(invalid.error, /Invalid result.json/)
  const sandbox = f.context.capabilities.require(AgentSandboxProcessCapability)
  sandbox.readFile = async () => { throw Object.assign(Error('I/O temporarily unavailable'), { code: 'EIO' }) }
  await assert.rejects(f.provider.inspect(handleFor(f.receipt), f.context), /I\/O temporarily unavailable/)
})

test('unknown cancellation accepts only successful original-account quiescence and release', async () => {
 const f=fixture(),handle=handleFor(f.receipt);handle.metadata.account={version:1,agent:'codex'}
 f.state({state:'unknown'})
 for(const result of ['denied',false,true]) {
  f.provider.accounts.cancelQuiescent=async()=>{if(result==='denied')throw Error('original attachment unavailable');return result}
  const outcome=await f.provider.cancel(handle,f.context)
  assert.equal(outcome.status,result===true?'cancelled':'unknown')
 }
 assert(!f.calls.includes('start'))
})

test('definitive rejection and sealed cancellation settle without fabricated CLI exit or handoff files', async()=>{
 const f=fixture(),handle=handleFor(f.receipt);handle.metadata.account={version:1,agent:'codex'}
 f.state({state:'not_started',reason:'startup_rejected'})
 const rejected=await f.provider.inspect(handle,f.context)
 assert.equal(rejected.status,'failed');assert.match(rejected.error,/rejected before launch/)
 assert.equal(rejected.controlEvidence.outcome,'failed')
 f.state({state:'not_started',reason:'cancelled'})
 assert.equal((await f.provider.inspect(handle,f.context)).status,'cancelled')
 assert.equal((await f.provider.cancel(handle,f.context)).status,'cancelled')
 assert(!f.calls.includes('start'));assert.equal(f.files.size,0)
})

test('provider pins standard delivery in its receipt and commits exports without losing the legacy handoff', async () => {
  const f = fixture()
  f.request.input.delivery = { mode: 'files', paths: ['implement.md'] }
  const started = await f.provider.start(f.request, f.context)
  assert.deepEqual(started.handle.metadata.delivery, f.request.input.delivery)
  assert(Buffer.from(f.files.get('task.md')).toString().includes('implement.md'))
  f.state({state:'exited',exitCode:0})
  f.files.set('report.md', Buffer.from('Implemented'))
  f.files.set('result.json', Buffer.from(JSON.stringify({schemaVersion:1,invocationId:f.receipt.invocationId,decision:'completed',summary:'Done',evidence:[]})))
  const result = await f.provider.inspect(started.handle, f.context)
  assert.equal(result.status,'succeeded')
  assert.equal(result.result.export.status,'completed')
  assert.equal(result.result.artifacts[0].versionId,'immutable')
  assert.equal(result.result.data.acceptance,'agent-report-only')
  assert.deepEqual(f.deliveries[0].request.delivery,f.request.input.delivery)
  assert.equal(f.calls.filter(c=>c==='start').length,1)
})

test('Claude exit zero still requires a matching handoff and collection never replays the CLI',async()=>{
  const f = fixture(LoopFactoryClaude)
  f.state({state:'exited',exitCode:0})
  const missing = await f.provider.start(f.request,f.context)
  assert.equal(missing.status,'failed')
  assert.match(missing.error,/report.md.*ENOENT/)
  assert.equal(f.calls.filter(c=>c==='start').length,1)
  const success = fixture(LoopFactoryClaude)
  const delivery = {mode:'files',paths:['implement.md']}
  const started = await success.provider.start({...success.request,input:{...success.request.input,delivery}},success.context)
  success.files.set('report.md',Buffer.from('verified'))
  success.files.set('result.json',Buffer.from(JSON.stringify({schemaVersion:1,invocationId:success.context.invocationId,
    decision:'completed',summary:'checked',evidence:[]})))
  success.state({state:'exited',exitCode:0})
  const final = await success.provider.inspect(started.handle,success.context)
  assert.equal(final.status,'succeeded')
  assert.equal(final.result.data.acceptance,'agent-report-only')
  assert.equal(final.result.export.status,'completed')
  success.calls.length = 0
  await success.provider.recoverDelivery(started.handle,{delivery,result:final.result},success.context)
  assert.deepEqual(success.calls,[])
  assert.equal(success.deliveries.length,2)
})

test('a definitive launch receipt survives loss of the next Runner observation', async () => {
  for (const [state, status] of [[{state:'not_started', reason:'startup_rejected'}, 'failed'],
    [{state:'not_started', reason:'cancelled'}, 'cancelled'], [{state:'exited', exitCode: 71}, 'failed']]) {
    const f = fixture()
    f.state(state)
    f.context.capabilities.require(AgentSandboxProcessCapability).inspect = async () => ({state:'unknown'})
    const result = await f.provider.start(f.request, f.context)
    assert.equal(result.status, status)
    assert.equal(result.controlEvidence.outcome, status)
    assert.equal(f.calls.filter(c => c === 'start').length, 1)
  }
})

test('a foreign preparation receipt cannot write the task, checkpoint or attach an account', async () => {
  const f = fixture()
  f.context.capabilities.require(AgentSandboxProcessCapability).prepare = async () =>
    ({ ...f.receipt, invocationId: randomUUID() })
  f.provider.accounts.attach = async () => { f.calls.push('attach') }
  await assert.rejects(f.provider.start(f.request, f.context), /does not belong/)
  assert.deepEqual(f.calls, [])
})

test('only the exact pinned and witnessed report can replace a missing root report', async () => {
  for (const mode of ['custom', 'primary', 'unlisted', 'wrongInvocation', 'empty', 'invalidUtf8', 'forbidden', 'tampered', 'reserved']) {
    const f = fixture(LoopFactoryCodex, true)
    const path = mode === 'reserved' ? 'task.md' : 'evidence/implementation.md'
    f.request.input.delivery = { mode: 'files', paths: ['candidate.json'], reportPath: path }
    const { handle } = await f.provider.start(f.request, f.context)
    f.state({ state: 'exited', exitCode: 0 })
    if (mode === 'primary') f.files.set('report.md', Buffer.from('Primary'))
    f.files.set(path, mode === 'invalidUtf8' ? Buffer.from([0xff]) : Buffer.from(mode === 'empty' ? '  ' : 'Declared'))
    f.files.set('candidate.json', Buffer.from('{}'))
    f.files.set('result.json', Buffer.from(JSON.stringify({ schemaVersion: 1,
      invocationId: mode === 'wrongInvocation' ? randomUUID() : f.receipt.invocationId,
      decision: 'completed', summary: 'Ready', evidence: mode === 'unlisted' ? [] : [path, 'candidate.json'] })))
    const sandbox = f.context.capabilities.require(AgentSandboxProcessCapability)
    const read = sandbox.readFile.bind(sandbox)
    let reads = 0
    sandbox.readFile = async (receipt, key) => {
      if (mode === 'forbidden' && key === 'report.md') throw Error('Permission denied')
      if (key === path) reads++
      const value = await read(receipt, key)
      return mode === 'tampered' && key === path ? { ...value, sha256: '0'.repeat(64) } : value
    }
    const inspect = () => f.provider.inspect(handle, f.context)
    if (mode === 'forbidden' || mode === 'tampered') {
      await assert.rejects(inspect, /Permission denied|digest mismatch/)
      continue
    }
    const observation = await inspect()
    if (mode !== 'custom' && mode !== 'primary') {
      assert.equal(observation.status, 'failed', mode)
      continue
    }
    assert.equal(observation.status, 'succeeded')
    assert.equal(observation.result.text, 'Declared') // Explicit export summary is independent from the sealed handoff.
    assert.equal(observation.result.data.reportSha256, createHash('sha256').update(mode === 'primary' ? 'Primary' : 'Declared').digest('hex'))
    assert.equal(observation.result.data.artifacts[0].path, mode === 'primary' ? 'report.md' : path)
    assert.equal(observation.result.report.path, path)
    assert.equal(observation.result.report.status, 'completed')
    if (mode === 'custom') assert.equal(reads, 1)
  }
})
