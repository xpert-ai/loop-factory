// Adapted from xpert-ai/xpert-data (MIT, copyright 2026 XpertAI).
import assert from 'node:assert/strict'
import test from 'node:test'
import { plugins } from './packages.mjs'
import { readFile } from 'node:fs/promises'
import { packageNames, assertPackageNames, assertArchives, assertReleaseMinorAlignment, assertNewerVersion, registryMetadata, waitForPublishedArchive, needsPublicationConfirmation, assertPublicSdk } from './release.mjs'

test('only the main plugin and optional Computer adapter are public', async () => {
  const packages = await plugins()
  assertPackageNames(packages)
  assert.deepEqual(packages.map(item => item.manifest.name).sort(),
    ['@xpert-ai/plugin-loopfactory', '@xpert-ai/plugin-loopfactory-computer'])
})
test('missing, duplicate, renamed, swapped and extra packages fail before publication', () => {
  const packages = Object.entries(packageNames).map(([directory, name]) => ({ directory, manifest: { name } }))
  const [main, adapter] = packages
  assertPackageNames([adapter, main])
  assert.throws(() => assertPackageNames([main, main]), /identities/)
  assert.throws(() => assertPackageNames([...packages, { directory: 'other', manifest: { name: 'other' } }]), /identities/)
  assert.throws(() => assertPackageNames([{ ...main, manifest: adapter.manifest }, { ...adapter, manifest: main.manifest }]), /identities/)
  assert.throws(() => assertPackageNames([main, { ...adapter, manifest: { ...adapter.manifest, private: true } }]), /identities/)
  assert.throws(() => assertPackageNames(packages.slice(1)), /identities/)
  packages[0].manifest.name = '@xpert-ai/renamed'
  assert.throws(() => assertPackageNames(packages), /identities/)
})
test('every public package needs exactly one archive of the expected version', async () => {
  const packages = await plugins()
  const archives = packages.map(({ manifest: { name, version } }) => ({ name, version }))
  const [main, adapter] = archives
  assertArchives(packages, [adapter, main])
  for (const invalid of [[main], [adapter, adapter], [main, { ...adapter, version: '0.0.0-stale' }], [...archives, main]])
    assert.throws(() => assertArchives(packages, invalid), /Archive list/)
})
test('public LoopFactory packages share a minor release line', () => {
  assertReleaseMinorAlignment([
    { manifest: { name: '@xpert-ai/plugin-loopfactory', version: '0.2.0' } },
    { manifest: { name: '@xpert-ai/plugin-loopfactory-computer', version: '0.2.1' } }
  ])
  assert.throws(() => assertReleaseMinorAlignment([
    { manifest: { name: '@xpert-ai/plugin-loopfactory', version: '0.2.0' } },
    { manifest: { name: '@xpert-ai/plugin-loopfactory-computer', version: '0.1.1' } }
  ]), /minor versions must match/)
})
test('SOPs, runtime and shared UI remain private', async () => {
  for (const [directory, name] of [['shadcn-ui', '@xpert-ai/plugin-shadcn-ui'], ['coding-runtimes', '@loopfactory/runtimes'], ['coding-project', '@loopfactory/coding-project'], ['code-review', '@loopfactory/code-review'], ['software-delivery', '@loopfactory/software-delivery']]) {
    const manifest = JSON.parse(await readFile(new URL(`../packages/${directory}/package.json`, import.meta.url)))
    assert.equal(manifest.private, true); assert.equal(manifest.name, name)
  }
})
test('a release cannot reuse or lower the latest version', () => {
  assertNewerVersion('0.8.1', '0.8.0')
  assertNewerVersion('0.10.0', '0.9.9')
  for (const version of ['0.8.0', '0.7.4', '0.8.1-beta.1']) assert.throws(() => assertNewerVersion(version, '0.8.0'))
})
test('registry errors cannot be mistaken for an unpublished version', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => ({ status: 503, ok: false }))
  await assert.rejects(registryMetadata('@xpert-ai/plugin-loopfactory', '0.8.1'), /HTTP 503/)
  mock.mock.mockImplementation(async () => ({ status: 404, ok: false }))
  assert.equal(await registryMetadata('@xpert-ai/plugin-loopfactory', '0.8.1'), null)
})

test('accepted packages can remain invisible while npm processes them', async () => {
  const item = { name: '@xpert-ai/plugin-loopfactory', version: '0.4.1', integrity: 'sha512-expected' }
  const published = { dist: { integrity: item.integrity } }
  const responses = [null, null, published], waits = []
  assert.equal(await waitForPublishedArchive(item, {
    lookup: async () => responses.shift(), wait: async delay => waits.push(delay), attempts: 3, interval: 15, report() {}
  }), published)
  assert.deepEqual(waits, [15, 15])
})

test('registry confirmation is bounded and never accepts a different archive', async () => {
  const item = { name: '@xpert-ai/plugin-loopfactory', version: '0.3.1', integrity: 'sha512-expected' }
  await assert.rejects(waitForPublishedArchive(item, {
    lookup: async () => null, wait: async () => {}, attempts: 2, report() {}
  }), /do not bump the version or republish blindly/)
  await assert.rejects(waitForPublishedArchive(item, {
    lookup: async () => ({ dist: { integrity: 'sha512-different' } }), report() {}
  }), /integrity mismatch/)
})

test('later releases preserve completed version tags and recover only untagged matching archives', () => {
  const published = { dist: { integrity: 'sha512-accepted' } }
  assert.equal(needsPublicationConfirmation(published, 'sha512-accepted', 'earlier-commit'), false)
  assert.equal(needsPublicationConfirmation(published, 'sha512-accepted', null), true)
  assert.equal(needsPublicationConfirmation(published, 'sha512-different', null), false)
  assert.equal(needsPublicationConfirmation(null, 'sha512-new', null), true)
  assert.throws(() => needsPublicationConfirmation(null, 'sha512-new', 'existing-tag'), /not readable/)
})

test('public release cannot claim compatibility with an unpublished or lower SDK', () => {
 const manifest = {devDependencies: {'@xpert-ai/plugin-sdk':'file:preview.tgz'}, peerDependencies:{'@xpert-ai/plugin-sdk':'^3.41.0'}}
 assert.throws(()=>assertPublicSdk(manifest), /preview-only/)
 manifest.devDependencies['@xpert-ai/plugin-sdk']='3.42.0'
 assert.throws(()=>assertPublicSdk(manifest), /minimum peer/)
 manifest.peerDependencies['@xpert-ai/plugin-sdk']='^3.42.0'
 assertPublicSdk(manifest)
})
