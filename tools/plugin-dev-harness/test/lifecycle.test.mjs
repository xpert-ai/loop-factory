import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const harness = fileURLToPath(new URL('../dist/index.js', import.meta.url))
const dependencies = fileURLToPath(new URL('../node_modules', import.meta.url))

function exercise({ failures = [], commonjs = false, invalidConfig = false, mocks = false, missingDependency = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'loopfactory-harness-test-'))
  try {
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'fixture-workspace', private: true }))
    symlinkSync(dependencies, join(directory, 'node_modules'), 'dir')
    const tracePath = join(directory, 'trace.jsonl')
    const plugin = join(directory, commonjs ? 'fixture.cjs' : 'fixture.mjs')
    const body = `
const failures = ${JSON.stringify(failures)};
const trace = (event) => {
  appendFileSync(${JSON.stringify(tracePath)}, JSON.stringify(event) + '\\n');
  if (failures.includes(event)) throw Error('fixture failure: ' + event);
};
class FixtureModule {
  onModuleInit() { trace('nest:init'); }
  onModuleDestroy() { trace('nest:destroy'); }
  onPluginBootstrap() { trace('bootstrap'); }
  onPluginDestroy() { trace('destroy'); }
}
const plugin = {
  meta: { name: 'fixture-plugin', version: '1.0.0' },
  config: {
    defaults: { enabled: true },
    schema: { safeParse: (value) => value.enabled === true
      ? { success: true, data: { enabled: true, validated: true } }
      : { success: false, error: { issues: [{ path: ['enabled'], message: 'must be true' }] } } }
  },
  register(ctx) {
    if (!ctx.config.validated) throw Error('validated config missing');
    trace('register');
    return { module: FixtureModule, providers: [${missingDependency
      ? "{ provide: 'fixture-token', useFactory: (value) => value, inject: ['missing-token'] }"
      : "{ provide: 'fixture-token', useValue: 42 }"}] };
  },
  onInit(ctx) {
    if (ctx.resolve('fixture-token') !== 42) throw Error('Nest context not bound');
    trace('init');
  },
  onStart() { trace('start'); },
  onStop() { trace('stop'); }
};
`
    writeFileSync(plugin, commonjs
      ? `const { appendFileSync } = require('node:fs');\n${body}\nexports.default = plugin;\n`
      : `import { appendFileSync } from 'node:fs';\n${body}\nexport default plugin;\n`)
    const config = join(directory, 'config.json')
    writeFileSync(config, JSON.stringify(invalidConfig ? { enabled: false } : {}))
    const result = spawnSync(process.execPath, [harness, '--workspace', directory, '--plugin', plugin,
      '--config', config, ...(mocks ? [] : ['--no-mocks'])], {
      encoding: 'utf8', timeout: 20_000, env: { ...process.env, NODE_PATH: '' }
    })
    assert.ifError(result.error)
    let events = []
    try { events = readFileSync(tracePath, 'utf8').trim().split('\n').map(JSON.parse) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    return { status: result.status, output: result.stdout + result.stderr, events }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

for (const commonjs of [false, true]) {
  test(`loads ${commonjs ? 'CommonJS default' : 'ESM'} with validated config and completes the lifecycle`, () => {
    const result = exercise({ commonjs })
    assert.equal(result.status, 0, result.output)
    assert.deepEqual(result.events, ['register', 'nest:init', 'init', 'start', 'bootstrap', 'destroy', 'stop', 'nest:destroy'])
    assert.match(result.output, /Plugin loaded successfully/)
  })
}

test('supports the explicit mock mode without external services', () => {
  const result = exercise({ mocks: true })
  assert.equal(result.status, 0, result.output)
  assert.match(result.output, /mocks: enabled/)
})

test('rejects invalid configuration before registering the plugin', () => {
  const result = exercise({ invalidConfig: true })
  assert.equal(result.status, 1, result.output)
  assert.deepEqual(result.events, [])
  assert.match(result.output, /enabled: must be true/)
})

test('reports Nest injection failure and still invokes the plugin stop hook', () => {
  const result = exercise({ missingDependency: true })
  assert.equal(result.status, 1, result.output)
  assert.deepEqual(result.events, ['register', 'stop'])
  assert.match(result.output, /missing-token/)
  assert.doesNotMatch(result.output, /Plugin loaded successfully/)
})

for (const stage of ['init', 'start', 'bootstrap', 'destroy', 'stop', 'nest:destroy']) {
  test(`${stage} failure fails verification and still attempts remaining cleanup`, () => {
    const result = exercise({ failures: [stage] })
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, new RegExp(`fixture failure: ${stage}`))
    assert.doesNotMatch(result.output, /Plugin loaded successfully/)
    assert.deepEqual(result.events.slice(-3), ['destroy', 'stop', 'nest:destroy'])
  })
}

test('preserves the startup failure together with shutdown failures', () => {
  const result = exercise({ failures: ['start', 'destroy', 'stop'] })
  assert.equal(result.status, 1, result.output)
  for (const stage of ['start', 'destroy', 'stop']) assert.match(result.output, new RegExp(`fixture failure: ${stage}`))
  assert.deepEqual(result.events.slice(-3), ['destroy', 'stop', 'nest:destroy'])
  assert.doesNotMatch(result.output, /Plugin loaded successfully/)
})
