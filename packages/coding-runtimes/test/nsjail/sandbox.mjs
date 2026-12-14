// Test-only bridge from the public SDK capability to a disposable Linux Runner.
// No user runtime, token, host workspace, published port, or production adapter is used.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const rpc = readFileSync(new URL('./runner.py', import.meta.url), 'utf8')
const messages = readFileSync(new URL('./messages.py', import.meta.url), 'utf8')
const docker = (args, input, env) => execFileSync('docker', args,
  { input, env, encoding: 'utf8', timeout: 45000, stdio: ['pipe', 'pipe', 'pipe'] }).trim()
const quote = arg => "'" + arg.replaceAll("'", "'\\''") + "'"

export async function withRunner(image, run) {
  assert.match(image ?? '', /^sha256:[a-f0-9]{64}$/, 'Set LOOPFACTORY_NSJAIL_IMAGE to a trusted local Docker image ID')
  const runner = docker(['run', '--pull', 'never', '--rm', '-d', '--network', 'none', '--platform', 'linux/arm64',
    '--privileged', '--cgroupns=host', '--tmpfs', '/sandbox:exec,size=128m',
    '-e', 'XPERT_NSJAIL_WORKSPACE_ROOT=/sandbox', '-e', 'XPERT_NSJAIL_RUNNER_TOKEN',
    '-e', 'XPERT_NSJAIL_USE_CGROUP_V2=true', '-e', 'XPERT_NSJAIL_EGRESS_ENABLED=false',
    '-e', 'XPERT_NSJAIL_RLIMIT_AS_MB=2097152', image], undefined,
    { ...process.env, XPERT_NSJAIL_RUNNER_TOKEN: randomBytes(32).toString('hex') })
  assert.match(runner, /^[0-9a-f]{64}$/)
  const request = (method, path, body) => {
    const result = JSON.parse(docker(['exec', '-i', runner, 'python3', '-c', rpc], JSON.stringify([method, path, body])))
    if (result?.httpError) throw Object.assign(new Error(method + ' ' + path + ' HTTP ' + result.httpError + ' ' + result.code),
      { status: result.httpError })
    return result
  }
  try {
    const deadline = Date.now() + 20000
    let health
    while (!health) {
      try { health = request('GET', '/health') }
      catch (error) {
        if (Date.now() > deadline) throw error
        await delay(400)
      }
    }
    for (const capability of ['processPrivateFiles', 'processStartup', 'processCancellation']) {
      assert.equal(health.capabilities[capability], true, capability)
    }
    const runtimeId = randomBytes(16).toString('hex')
    request('POST', '/v1/runtimes', { runtimeId, workingDirectory: '/workspace' })
    const api = (method, path, data) => request(method, '/v1/runtimes/' + runtimeId + path, data)
    let removed = false
    const remove = () => {
      api('DELETE', '')
      removed = true
    }
    try {
      const [uploaded] = api('POST', '/files/upload', { files: [
        { path: '/workspace/messages.py', contentBase64: Buffer.from(messages).toString('base64') }
      ] })
      assert.equal(uploaded.error, null)
      await run((...args) => sandbox(api, 'nsjail-' + runtimeId, ...args), remove)
    } finally { if (!removed) remove() }
  } finally {
    docker(['stop', '-t', '5', runner])
  }
}

function sandbox(api, environmentId, invocationId, deployment, mode) {
  const processId = randomUUID(), executionDirectory = '/workspace/.agent-invocations/' + invocationId
  const receipt = { version: 1, invocationId, processId, environmentId, executionDirectory, workspacePath: '/workspace' }
  const attachment = (op, data) => api('POST', '/private-files/' + op, data)
  const services = () => api('GET', '/services').filter(s => s.serviceId === processId)
  const state = service => {
    if (!service) return { state: 'unknown' }
    if (['failed', 'stopped'].includes(service.status)) return { state: 'exited', exitCode: service.exitCode }
    return { state: 'running' }
  }
  // Model a missing Runner runtime as an unconfirmed outcome, never as an exit.
  const observe = get => {
    try { return state(get()) } catch (error) {
      if (error.status !== 404) throw error
      return { state: 'unknown' }
    }
  }
  let handle, launches = 0, releases = 0
  return {
    get launches() { return launches },
    get releases() { return releases },
    async prepare(id) {
      assert.equal(id, invocationId)
      return receipt
    },
    privateFiles: {
      async preparePrivateFiles(actual) {
        assert.deepEqual(actual, receipt)
        handle = attachment('prepare', { processId })
        return handle
      },
      async writePrivateFile(actual, path, bytes, expectedHash) {
        assert.deepEqual(actual, handle)
        assert.equal(path, 'api-key')
        return attachment('write', { handle, path, contentBase64: bytes.toString('base64'), expectedHash })
      },
      async readPrivateFile(actual, path, maxBytes) {
        assert.deepEqual(actual, handle)
        assert.equal(path, 'api-key')
        const file = attachment('read', { handle, path, maxBytes })
        return { buffer: Buffer.from(file.contentBase64, 'base64'), sha256: file.sha256 }
      },
      async releasePrivateFiles(actual) {
        assert.deepEqual(actual, handle)
        attachment('release', { handle })
        releases++
      }
    },
    async writeFile(actual, name, bytes, expected) {
      assert.deepEqual(actual, receipt)
      assert.equal(expected, null)
      assert.equal(name, 'task.md')
      assert(!bytes.includes('synthetic-claude-test'))
      const [file] = api('POST', '/files/upload', { files: [
        { path: executionDirectory + '/' + name, contentBase64: bytes.toString('base64') }
      ] })
      assert.equal(file.error, null)
    },
    async readFile(actual, name, limit) {
      assert.deepEqual(actual, receipt)
      const [file] = api('POST', '/files/download', { paths: [executionDirectory + '/' + name] })
      if (file.error === 'file_not_found') throw Object.assign(new Error(name), { code: 'ENOENT' })
      assert.equal(file.error, null)
      const buffer = Buffer.from(file.contentBase64, 'base64')
      assert(buffer.length <= limit)
      assert(!buffer.includes('synthetic-claude-test'))
      return { buffer, sha256: createHash('sha256').update(buffer).digest('hex') }
    },
    async start(actual, args, checkpoint, options) {
      assert.deepEqual(actual, receipt)
      assert.deepEqual(options.privateFiles, handle)
      await checkpoint()
      assert.equal(++launches, 1)
      const command = ['timeout', '--signal=TERM', '--kill-after=5s', Math.ceil(deployment.timeoutMs / 1000) + 's',
        'python3', '/workspace/messages.py', mode, invocationId, createHash('sha256').update('synthetic-claude-test').digest('hex'),
        deployment.command, ...deployment.args, ...args].map(quote).join(' ')
      assert(!command.includes('literal $(exit 85)') && !command.includes('synthetic-claude-test'))
      const result = api('POST', '/services', { command, serviceId: processId, cwd: '/workspace',
        env: [], startupMode: 'process', privateFiles: handle, generation: handle.generation })
      assert.equal(result.generation, handle.generation)
      // Both forms of acknowledgement loss happen after Runner accepted the process.
      if (mode === 'cancel' || mode === 'loss') throw Error('Launch response lost')
      return { state: 'unknown' }
    },
    async inspect(actual) {
      assert.deepEqual(actual, receipt)
      return observe(() => services()[0])
    },
    async stop(actual) {
      assert.deepEqual(actual, receipt)
      return observe(() => api('DELETE', '/services/' + processId + '?generation=' + handle.generation))
    },
    replace(name, text) {
      assert.equal(name, 'check.txt')
      const [file] = api('POST', '/files/upload', { atomic: true, files: [
        { path: executionDirectory + '/' + name, contentBase64: Buffer.from(text).toString('base64') }
      ] })
      assert.equal(file.error, null)
    },
    verifyStopped() {
      const records = services()
      assert.equal(records.length, 1)
      assert.equal(state(records[0]).state, 'exited')
      assert.equal(releases, 1)
      assert.throws(() => attachment('read', { handle, path: 'api-key', maxBytes: 1024 }),
        /HTTP 404 private_attachment_unavailable/)
      assert.equal(launches, 1)
    }
  }
}
