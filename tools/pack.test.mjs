import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { hooks } from './pack-manifest.mjs'
import { packSops } from './pack-sops.mjs'
import { assertAdapterFiles } from './release.mjs'

test('the optional adapter ships its own entry and metadata without the main product assets', () => {
  const files = ['package/LICENSE', 'package/README.md', 'package/package.json', 'package/dist/index.js']
  assertAdapterFiles(files)
  assert.throws(() => assertAdapterFiles(files.slice(0, -1)), /Missing/)
  for (const extra of ['sops/plugin.json', 'modules/coding-runtimes/dist/index.js', 'skills/unexpected/SKILL.md', 'dist/index.js'])
    assert.throws(() => assertAdapterFiles([...files, 'package/' + extra]), /Unexpected/)
})

test('pnpm dependency conversion order does not affect packed metadata or reorder exports', () => {
  const first = { z: '1', a: '2' }
  const second = { a: '2', z: '1' }
  const manifest = deps => ({
    dependencies: deps, devDependencies: deps, peerDependencies: deps, optionalDependencies: deps,
    exports: { '.': { import: './index.js', default: './fallback.js' } }
  })
  const packed = hooks.beforePacking(manifest(first))
  assert.deepEqual(packed, manifest(first))
  assert.equal(JSON.stringify(packed), JSON.stringify(manifest(second)))
})

test('SOP ZIP ignores file metadata, keeps original files intact and distinguishes content changes', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'loopfactory-zip-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'sops'), archive = join(dir, 'bundle.zip')
  const path = 'stages/intro.md', source = join(root, path)
  await mkdir(join(root, 'stages'), { recursive: true })
  await writeFile(join(root, 'plugin.json'), '{}')
  await writeFile(source, '繁體中文')
  await chmod(source, 0o600)
  await utimes(source, 1700000000, 1700000000)
  const before = await stat(source)
  await packSops(root, archive, [path, 'plugin.json'])
  const original = await readFile(archive)
  const after = await stat(source)
  assert.equal(after.mtimeMs, before.mtimeMs)
  assert.equal(after.mode, before.mode)
  await chmod(source, 0o644)
  await utimes(source, 1800000000, 1800000000)
  await packSops(root, archive, ['plugin.json', path])
  assert.deepEqual(await readFile(archive), original)
  assert.equal(execFileSync('unzip', ['-p', archive, path], { encoding: 'utf8' }), '繁體中文')
  await writeFile(source, '简体中文')
  await packSops(root, archive, [path, 'plugin.json'])
  assert.notDeepEqual(await readFile(archive), original)
  await packSops(root, archive, ['plugin.json'])
  assert.equal(execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }), 'plugin.json\n')
})

test('a missing SOP resource preserves the previous archive and leaves no staging files', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'loopfactory-zip-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'sops'), archive = join(dir, 'bundle.zip')
  await mkdir(root)
  await writeFile(join(root, 'plugin.json'), '{}')
  await packSops(root, archive, ['plugin.json'])
  const original = await readFile(archive)

  await assert.rejects(packSops(root, archive, ['plugin.json', 'missing.md']), { code: 'ENOENT' })
  assert.deepEqual(await readFile(archive), original)
  assert.deepEqual((await readdir(dir)).sort(), ['bundle.zip', 'sops'])
})
