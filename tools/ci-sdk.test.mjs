import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { previewArchive, verifyArchive } from './ci-sdk.mjs'
test('preview SDK download is locked to reviewed bytes, never arbitrary replacements', () => {
  const bytes = Buffer.from('reviewed archive'), integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
  const archive = previewArchive(`    resolution: {integrity: ${integrity}, tarball: file:artifacts/host-sdk/sdk.tgz}`)
  assert.equal(archive.path, 'artifacts/host-sdk/sdk.tgz')
  verifyArchive(bytes, archive)
  assert.throws(() => verifyArchive(Buffer.from('other'), archive), /integrity/)
  assert.equal(previewArchive('resolution: {integrity: sha512-public}'), null)
})
