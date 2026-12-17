import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('HTTPS launcher preserves login, custom endpoints, API keys and literal prompt arguments', async t => {
  const root = await mkdtemp(join(tmpdir(), 'loopfactory-https-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = await readFile(new URL('../images/nsjail-codex/codex-https', import.meta.url), 'utf8')
  const binary = '/opt/loopfactory-cli/0.174.0/vendor/aarch64-unknown-linux-musl/bin/codex'
  const fixture = join(root, 'fixture')
  await writeFile(fixture, '#!/bin/sh\nprintf "%s\\000" "$@"\n', { mode: 0o700 })
  const script = source.replace('cli=' + binary, 'cli="$FIXTURE"')
  assert.notEqual(script, source)
  const run = (args, env = {}, name = 'codex-https') => execFileSync('/bin/sh', ['-c', script, name, ...args], {
    encoding: 'utf8', env: { FIXTURE: fixture, ...env }
  }).split('\0').slice(0, -1)
  const login = ['login', '--device-auth']
  const job = ['exec', '--model', 'fixture', '--json', 'two words\n$(exit 1) "quoted"']
  assert.deepEqual(run(login), login)
  for (const key of ['CODEX_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL']) {
    assert.deepEqual(run(job, { [key]: 'fixture' }), job)
  }
  const args = run(job)
  const xhigh = '/opt/loopfactory-cli/0.174.0/codex-https-xhigh'
  assert.deepEqual(run(login, {}, xhigh), login)
  for (const key of ['CODEX_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL']) {
    assert.deepEqual(run(job, { [key]: 'fixture' }, xhigh), job)
  }
  assert.ok(!args.some(arg => arg.startsWith('model_reasoning_effort=')))
  assert.deepEqual(run(job, {}, xhigh), [
    ...args.slice(0, 1 - job.length), '-c', 'model_reasoning_effort="xhigh"', ...job.slice(1)
  ])
  assert.equal(args[0], 'exec')
  assert.deepEqual(args.slice(1 - job.length), job.slice(1))
  const flags = args.slice(1, 1 - job.length)
  assert.ok(flags.every((arg, i) => i % 2 ? !arg.includes('base_url') : arg === '-c'))
  assert.ok(flags.includes('model_provider="loopfactory_https"'))
  for (const setting of ['wire_api="responses"', 'requires_openai_auth=true', 'supports_websockets=false',
    'stream_idle_timeout_ms=90000', 'request_max_retries=1', 'stream_max_retries=4']) {
    assert.ok(flags.includes('model_providers.loopfactory_https.' + setting))
  }
})
