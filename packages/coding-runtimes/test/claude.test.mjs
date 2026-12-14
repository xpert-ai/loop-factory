import 'reflect-metadata'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { agentRuntimeDeploymentSpecSchema } from '@xpert-ai/plugin-sdk'
import { LoopFactoryClaude, CLAUDE_PROVIDER } from '../dist/claude.js'
import { configSchema } from '../dist/config.js'

const scope = { projectId: randomUUID() }
const enabled = { enabled: true, claudeEnabled: true }
const provider = config => new LoopFactoryClaude(async () => configSchema.parse(config))

test('Claude has a separate managed profile and requires explicit project and runtime enablement', async () => {
  const runtime = provider({ ...enabled, baseUrl: 'https://codex.invalid', model: 'codex-only' })
  assert.equal(CLAUDE_PROVIDER, 'loopfactory-claude')
  assert.equal(runtime.managedProfiles[0].reference, 'claude-sandbox')
  assert.equal(runtime.managedProfiles[0].environment, 'sandbox')
  assert.deepEqual(runtime.capabilities.delivery, { modes: ['files'], report: true, recovery: true })
  for (const config of [{}, { enabled: true }, { claudeEnabled: true }]) {
    assert.equal(await provider(config).resolveManagedDeployment('claude-sandbox', scope), undefined)
  }
  assert.equal(await runtime.resolveManagedDeployment('claude-sandbox', {}), undefined)
  assert.equal(await runtime.resolveManagedDeployment('codex-sandbox', scope), undefined)
  const deployment = await runtime.resolveManagedDeployment('claude-sandbox', scope)
  assert.deepEqual(agentRuntimeDeploymentSpecSchema.parse(deployment), deployment)
  assert.equal(deployment.type, 'sandbox')
  assert.equal(deployment.model, undefined)
  assert(!JSON.stringify(deployment).includes('codex'))
  assert.throws(() => configSchema.parse({ claudeExecutable: 'relative' }))
  assert.throws(() => configSchema.parse({ claudeModel: '--debug' }))
  assert.throws(() => configSchema.parse({ claudeApiKey: 'fixture' }))
})

test('Claude launch reads only the process key, keeps prompts off argv and ignores inherited credentials', async () => {
  const root = await mkdtemp(join(tmpdir(), 'claude-test-'))
  try {
    const executable = join(root, 'fixture cli'), task = join(root, 'task.md'), privateDir = join(root, 'private')
    await mkdir(privateDir)
    const prompt = '--model visible-only-on-stdin\n$(exit 91)\n'
    await writeFile(task, prompt)
    await writeFile(executable, `#!/bin/bash
set -eu
test "$ANTHROPIC_API_KEY" = synthetic
for name in ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL CODEX_API_KEY; do ! printenv "$name" >/dev/null || exit 82; done
test -d "$HOME" && test -d "$CLAUDE_CONFIG_DIR" && test -d "$TMPDIR"
printf '%s\\n' "$@" > args
cat > input
printf '%s' "$HOME" > home
`, { mode: 0o700 })
    const deployment = await provider({ ...enabled, claudeExecutable: executable, claudeModel: 'test-model' })
      .resolveManagedDeployment('claude-sandbox', scope)
    const launch = () => promisify(execFile)(deployment.command, [...deployment.args, task, root, privateDir], {
      cwd: root, env: { ANTHROPIC_AUTH_TOKEN: 'wrong', ANTHROPIC_BASE_URL: 'https://invalid.test', CODEX_API_KEY: 'other' }
    })
    await assert.rejects(launch())
    await assert.rejects(readFile(join(root, 'args')), { code: 'ENOENT' })
    await writeFile(join(privateDir, 'api-key'), 'synthetic')
    await launch()
    const args = (await readFile(join(root, 'args'), 'utf8')).trim().split('\n')
    assert(args.includes('--bare') && args.includes('--print') && args.includes('--no-session-persistence'))
    assert.equal(args.at(-1), 'test-model')
    assert(!args.some(arg => arg.includes('synthetic') || arg.includes('visible-only-on-stdin')))
    assert.equal(await readFile(join(root, 'input'), 'utf8'), prompt)
  } finally {
    const home = await readFile(join(root, 'home'), 'utf8').catch(() => '')
    if (/^\/tmp\/loopfactory-claude\.[a-zA-Z0-9]+$/.test(home)) await rm(home, { recursive: true, force: true })
    await rm(root, { recursive: true, force: true })
  }
})
