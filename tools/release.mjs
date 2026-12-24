// Adapted from xpert-ai/xpert-data (MIT, copyright 2026 XpertAI).
import { basename } from 'node:path'

export const packageNames = Object.freeze({
  loopfactory: '@xpert-ai/plugin-loopfactory',
  'loopfactory-computer': '@xpert-ai/plugin-loopfactory-computer'
})
export function assertPackageNames(packages) {
  const expected = new Map(Object.entries(packageNames))
  for (const { directory, manifest } of packages) {
    const key = basename(directory)
    if (!expected.has(key) || expected.get(key) !== manifest.name || manifest.private === true)
      throw new Error(`Unexpected public package identities: ${key} / ${manifest.name}`)
    expected.delete(key)
  }
  if (expected.size) throw new Error(`Missing public package identities: ${[...expected.values()].join(', ')}`)
}

export function assertArchives(packages, archives) {
  assertPackageNames(packages)
  assertReleaseMinorAlignment(packages)
  if (archives.length !== packages.length || !packages.every(({ manifest }) =>
    archives.some(item => item.name === manifest.name && item.version === manifest.version)))
    throw new Error('Archive list must match the public packages and their versions.')
}

export function assertReleaseMinorAlignment(packages) {
  const minors = new Set(packages.map(({ manifest }) => {
    const match = /^(\d+)\.(\d+)\.\d+$/.exec(manifest.version)
    if (!match) throw new Error('Expected stable public package version: ' + manifest.name + '@' + manifest.version)
    return match[1] + '.' + match[2]
  }))
  if (minors.size > 1)
    throw new Error('Public LoopFactory package minor versions must match: ' + [...minors].join(', '))
}
export function assertAdapterFiles(entries) {
  const expected = new Set(['package/package.json', 'package/dist/index.js', 'package/LICENSE', 'package/README.md'])
  for (const entry of entries) {
    if (entry && !expected.delete(entry)) throw new Error(`Unexpected Computer adapter file: ${entry}`)
  }
  if (expected.size) throw new Error(`Missing Computer adapter files: ${[...expected].join(', ')}`)
}

export function assertPublicSdk(manifest) {
  const version = manifest.devDependencies['@xpert-ai/plugin-sdk']
  if (!/^\d+\.\d+\.\d+$/.test(version) || manifest.peerDependencies['@xpert-ai/plugin-sdk'] !== '^' + version)
    throw new Error('Publication requires a tested public SDK version and matching minimum peer version. The paired-source SDK is preview-only.')
}

export function assertNewerVersion(version, latest) {
  const parse = value => {
    if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error(`Expected stable release version: ${value}`)
    return value.split('.').map(Number)
  }
  const next = parse(version), previous = parse(latest)
  for (let i = 0; i < 3; i++) {
    if (next[i] > previous[i]) return
    if (next[i] < previous[i]) break
  }
  throw new Error(`Refusing to move latest backwards or reuse it: ${version} <= ${latest}`)
}

export async function registryMetadata(name, version) {
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`, {
    signal: AbortSignal.timeout(30000), headers: { 'Cache-Control': 'no-cache' }
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Registry lookup failed: ${name}@${version}: HTTP ${response.status}`)
  return response.json()
}

export function needsPublicationConfirmation(published, integrity, existingTag) {
  if (!published && existingTag) throw new Error('Release tag exists but the npm version is not readable. Inspect registry processing before retrying.')
  // Published versions with a tag are complete, including on later main commits.
  // An exact archive without a tag can be recovered after an interrupted release.
  return !published || (!existingTag && published.dist?.integrity === integrity)
}

export async function waitForPublishedArchive(item, {
  lookup = registryMetadata,
  wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  attempts = 41,
  interval = 15000,
  report = console.log
} = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const published = await lookup(item.name, item.version)
    if (published) {
      if (published.dist?.integrity !== item.integrity) throw new Error(`Published archive integrity mismatch: ${item.name}@${item.version}`)
      return published
    }
    if (attempt < attempts) {
      report(`npm is processing ${item.name}@${item.version}; checking again in ${interval / 1000}s (${attempt}/${attempts - 1}).`)
      await wait(interval)
    }
  }
  throw new Error(`npm accepted ${item.name}@${item.version}, but registry processing has not completed. Inspect the saved artifacts and registry before retrying; do not bump the version or republish blindly.`)
}
