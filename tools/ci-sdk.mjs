// Download only the exact reviewed preview archive already pinned in pnpm-lock.yaml.
// This is a CI prerequisite, never a substitute for a published compatible SDK.
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './packages.mjs'
export function previewArchive(lock) {
  const matches = [...lock.matchAll(/resolution: \{integrity: (sha512-[A-Za-z0-9+/=]+), tarball: file:(artifacts\/host-sdk\/[a-zA-Z0-9.-]+\.tgz)\}/g)]
  if (!matches.length) return null
  if (matches.length !== 1) throw Error('Expected one pinned preview SDK archive')
  return { integrity: matches[0][1], path: matches[0][2] }
}
export function verifyArchive(bytes, expected) {
  if (`sha512-${createHash('sha512').update(bytes).digest('base64')}` !== expected.integrity)
    throw Error('Preview SDK integrity does not match pnpm-lock.yaml')
}
async function main() {
  const archive = previewArchive(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8'))
  if (!archive) return
  const destination = join(root, archive.path)
  let bytes
  try { bytes = await readFile(destination) } catch (error) { if (error.code !== 'ENOENT') throw error }
  if (!bytes) {
    const address = process.env.LOOPFACTORY_PREVIEW_SDK_URL
    if (!address) throw Error('Set repository variable LOOPFACTORY_PREVIEW_SDK_URL to the reviewed SDK archive, or upgrade to a tested public SDK. No preview archive is committed.')
    const url = new URL(address)
    if (url.protocol !== 'https:' || url.username || url.password) throw Error('Preview SDK requires an HTTPS URL without embedded credentials')
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw Error(`SDK download failed: HTTP ${response.status}`)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  verifyArchive(bytes, archive)
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, bytes)
  console.log('Pinned preview SDK verified. Public publication remains gated on a released SDK.')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
