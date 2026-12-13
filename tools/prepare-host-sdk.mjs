// Build the paired preview in a disposable copy of the pinned upstream source.
// These archives remain source previews, not published SDK compatibility claims.
import { execFileSync } from 'node:child_process'
import { readFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { root } from './packages.mjs'
import { previewArchives, verifyArchive } from './ci-sdk.mjs'

export function verifyContractsPatch(pin, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== pin.contractsPatchSha256)
    throw Error('Contracts preview patch does not match the source pin')
}

export function assertSource(pin, commit, status) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(pin.repository) || !/^[a-f0-9]{40}$/.test(pin.commit) ||
      !/^\d+\.\d+\.\d+$/.test(pin.version)) throw Error('Invalid host SDK source pin')
  if (commit !== pin.commit) throw Error('Host SDK checkout does not match the pinned commit')
  if (status.trim()) throw Error('Host SDK checkout must have no source changes')
}

async function main() {
  const pin = JSON.parse(await readFile(join(root, 'tools/host-sdk-source.json'), 'utf8'))
  assertSource(pin, pin.commit, '')
  const patch = await readFile(join(root, 'tools/host-sdk-i18n.patch'))
  verifyContractsPatch(pin, patch)
  const archives = previewArchives(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8'))
  if (process.argv[2] === '--source') {
    const preview = archives.length > 0
    console.log(`repository=${pin.repository}\ncommit=${pin.commit}\npreview=${preview}`)
    return
  }
  const platform = process.argv[2] && resolve(process.argv[2])
  if (!platform) throw Error('Usage: node tools/prepare-host-sdk.mjs /absolute/path/to/pinned-xpert-checkout')
  const git = args => execFileSync('git', args, { cwd: platform, encoding: 'utf8' }).trim()
  assertSource(pin, git(['rev-parse', 'HEAD']), git(['status', '--porcelain']))
  // Nx plugin workers append an ID to their Unix socket path (95-character limit).
  const base = process.platform !== 'win32' && tmpdir().length > 50 ? '/tmp' : tmpdir()
  const build = await mkdtemp(join(base, 'loopfactory-host-sdk-'))
  try {
    git(['checkout-index', '--all', '--prefix=' + build + sep])
    execFileSync('git', ['apply', '--whitespace=error', '-'], { cwd: build, input: patch })
    const packages = await buildPackages(build, pin, archives, base)
    assertSource(pin, git(['rev-parse', 'HEAD']), git(['status', '--porcelain']))
    const output = join(root, 'artifacts/host-sdk')
    await mkdir(output, { recursive: true })
    for (const { archive, bytes } of packages) await writeFile(join(output, archive), bytes)
    await writeFile(join(output, 'receipt.json'), JSON.stringify({ ...pin,
      packages: packages.map(({ bytes, ...metadata }) => metadata),
      validation: 'paired-source-preview; not a published SDK compatibility claim' }, null, 2) + '\n')
    console.log(`Built paired Contracts and SDK from ${pin.repository}@${pin.commit} with the pinned Contracts patch.`)
  } finally {
    await rm(build, { recursive: true, force: true })
  }
}

async function buildPackages(platform, pin, archives, base) {
  const env = { ...process.env, TMPDIR: base, NX_DAEMON: 'false', NX_NO_CLOUD: 'true', NODE_OPTIONS: '--max-old-space-size=6144' }
  execFileSync('corepack', ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'], { cwd: platform, env, stdio: 'inherit' })
  execFileSync('corepack', ['pnpm', 'exec', 'nx', 'run-many', '--target=build', '--projects=contracts,plugin-sdk',
    '--parallel=1', '--skip-nx-cache'], { cwd: platform, env, stdio: 'inherit' })
  const output = join(platform, 'artifacts/host-sdk')
  await mkdir(output, { recursive: true })
  const packages = []
  for (const name of ['contracts', 'plugin-sdk']) {
    const packageRoot = join(platform, 'packages', name)
    const manifest = JSON.parse(await readFile(join(packageRoot, 'dist/package.json'), 'utf8'))
    if (manifest.name !== `@xpert-ai/${name}` || manifest.version !== pin.version)
      throw Error(`Unexpected built host package: ${name}`)
    execFileSync('corepack', ['pnpm', 'pack', '--pack-destination', output], { cwd: packageRoot, env, stdio: 'pipe' })
    const archive = `xpert-ai-${name}-${manifest.version}.tgz`
    const bytes = await readFile(join(output, archive))
    const expected = archives.find(item => item.path === 'artifacts/host-sdk/' + archive)
    if (!expected) throw Error(`Missing lockfile integrity for ${archive}`)
    verifyArchive(bytes, expected)
    packages.push({ name: manifest.name, version: manifest.version, archive, bytes, integrity: expected.integrity })
  }
  return packages
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
