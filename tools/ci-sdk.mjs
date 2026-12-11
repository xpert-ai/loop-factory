// Source-built previews must match the reviewed bytes in the workspace lockfile.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './packages.mjs'
export function previewArchives(lock) {
  const matches = [...lock.matchAll(/resolution: \{integrity: (sha512-[A-Za-z0-9+/=]+), tarball: file:(artifacts\/host-sdk\/[a-zA-Z0-9.-]+\.tgz)\}/g)]
  const archives = matches.map(match => ({ integrity: match[1], path: match[2] }))
  if (new Set(archives.map(archive => archive.path)).size !== archives.length)
    throw Error('Duplicate pinned host SDK archive')
  return archives
}
export function verifyArchive(bytes, expected) {
  if (`sha512-${createHash('sha512').update(bytes).digest('base64')}` !== expected.integrity)
    throw Error(`Preview SDK integrity does not match pnpm-lock.yaml: ${expected.path}`)
}
export async function verifyPreviewArchives(workspace = root) {
  const archives = previewArchives(await readFile(join(workspace, 'pnpm-lock.yaml'), 'utf8'))
  for (const archive of archives) {
    let bytes
    try { bytes = await readFile(join(workspace, archive.path)) }
    catch (error) {
      if (error.code !== 'ENOENT') throw error
      throw Error(`Missing ${archive.path}. Run tools/prepare-host-sdk.mjs with the pinned Xpert checkout before installation.`, { cause: error })
    }
    verifyArchive(bytes, archive)
  }
  return archives.length
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = await verifyPreviewArchives()
  console.log(count ? `Verified ${count} pinned preview archives. npm publication remains disabled.` : 'Using public SDK dependencies.')
}
