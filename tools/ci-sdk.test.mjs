import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { previewArchives, verifyArchive, verifyPreviewArchives } from './ci-sdk.mjs'
import { assertSource, verifyContractsPatch } from './prepare-host-sdk.mjs'
import { plugins } from './packages.mjs'
test('workspace resolves Contracts and Plugin SDK from one pinned pair', async () => {
  const lock = await readFile(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8')
  const archives = previewArchives(lock)
  const root = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const published = await plugins()
  const version = root.devDependencies['@xpert-ai/plugin-sdk']
  // pnpm may generate multiple peer snapshots for the same archive.
  const resolutions = [...lock.matchAll(/^  '(@xpert-ai\/(?:contracts|plugin-sdk))@([^'(]+)/gm)]
  for (const name of ['contracts', 'plugin-sdk']) {
    const key = `@xpert-ai/${name}`
    const sources = new Set(resolutions.filter(([, pkg]) => pkg === key).map(([, , source]) => source))
    if (archives.length) {
      const archive = archives.find(item => item.path.startsWith(`artifacts/host-sdk/xpert-ai-${name}-`))
      assert.ok(archive, `Missing pinned ${name} archive`)
      assert.deepEqual(sources, new Set([`file:${archive.path}`]), name)
    } else {
      assert.match(version, /^\d+\.\d+\.\d+$/)
      assert.equal(root.devDependencies[key], version)
      for (const { manifest } of published) {
        assert.equal(manifest.devDependencies[key], version, manifest.name)
        assert.equal(manifest.peerDependencies[key], `^${version}`, manifest.name)
      }
      assert.deepEqual(sources, new Set([version]), name)
    }
  }
})
test('preview Contracts patch must match its pinned digest', () => {
  const patch = Buffer.from('reviewed patch')
  const pin = { contractsPatchSha256: createHash('sha256').update(patch).digest('hex') }
  verifyContractsPatch(pin, patch)
  assert.throws(() => verifyContractsPatch(pin, Buffer.from('changed patch')), /source pin/)
  assert.throws(() => verifyContractsPatch({}, patch), /source pin/)
})
test('paired SDK archives are locked to reviewed bytes, never arbitrary replacements', () => {
  const bytes = Buffer.from('reviewed archive'), integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
  const lock = `    resolution: {integrity: ${integrity}, tarball: file:artifacts/host-sdk/sdk.tgz}`
  const [archive, contracts] = previewArchives(`${lock}\n${lock.replace('sdk.tgz', 'contracts.tgz')}`)
  assert.equal(archive.path, 'artifacts/host-sdk/sdk.tgz')
  assert.equal(contracts.path, 'artifacts/host-sdk/contracts.tgz')
  verifyArchive(bytes, archive)
  assert.throws(() => verifyArchive(Buffer.from('other'), archive), /integrity/)
  assert.deepEqual(previewArchives('resolution: {integrity: sha512-public}'), [])
  assert.throws(() => previewArchives(`${lock}\n${lock}`), /Duplicate/)
})
test('missing or stale source-built archives fail before dependency installation', async t => {
  const workspace = await mkdtemp(join(tmpdir(), 'loopfactory-ci-sdk-'))
  t.after(() => rm(workspace, { recursive: true, force: true }))
  const bytes = Buffer.from('reviewed SDK'), integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
  await writeFile(join(workspace, 'pnpm-lock.yaml'),
    `resolution: {integrity: ${integrity}, tarball: file:artifacts/host-sdk/sdk.tgz}`)
  await assert.rejects(verifyPreviewArchives(workspace), /prepare-host-sdk/)
  await mkdir(join(workspace, 'artifacts/host-sdk'), { recursive: true })
  await writeFile(join(workspace, 'artifacts/host-sdk/sdk.tgz'), 'stale build')
  await assert.rejects(verifyPreviewArchives(workspace), /integrity/)
  await writeFile(join(workspace, 'artifacts/host-sdk/sdk.tgz'), bytes)
  assert.equal(await verifyPreviewArchives(workspace), 1)
})
test('host SDK builds reject a different revision or modified sources', () => {
  const pin = { repository: 'xpert-ai/xpert', commit: 'a'.repeat(40), version: '3.42.0' }
  assertSource(pin, pin.commit, '')
  assert.throws(() => assertSource(pin, 'b'.repeat(40), ''), /pinned commit/)
  assert.throws(() => assertSource(pin, pin.commit, ' M packages/plugin-sdk/src/index.ts'), /source changes/)
  assert.throws(() => assertSource(pin, pin.commit, '?? packages/plugin-sdk/src/extra.ts'), /source changes/)
  assert.throws(() => assertSource({ ...pin, commit: 'main' }, 'main', ''), /source pin/)
})
