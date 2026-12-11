// Build both public-contract packages from one immutable, clean upstream revision.
// These archives remain source previews, not published SDK compatibility claims.
import { execFileSync } from 'node:child_process'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { root } from './packages.mjs'
import { previewArchives } from './ci-sdk.mjs'

export function assertSource(pin, commit, status) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(pin.repository) || !/^[a-f0-9]{40}$/.test(pin.commit) ||
      !/^\d+\.\d+\.\d+$/.test(pin.version)) throw Error('Invalid host SDK source pin')
  if (commit !== pin.commit) throw Error('Host SDK checkout does not match the pinned commit')
  if (status.trim()) throw Error('Host SDK checkout must have no source changes')
}

async function main() {
  const pin = JSON.parse(await readFile(join(root, 'tools/host-sdk-source.json'), 'utf8'))
  assertSource(pin, pin.commit, '')
  if (process.argv[2] === '--source') {
    const preview = previewArchives(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).length > 0
    console.log(`repository=${pin.repository}\ncommit=${pin.commit}\npreview=${preview}`)
    return
  }
  const platform = process.argv[2] && resolve(process.argv[2])
  if (!platform) throw Error('Usage: node tools/prepare-host-sdk.mjs /absolute/path/to/pinned-xpert-checkout')
  const git = args => execFileSync('git', args, { cwd: platform, encoding: 'utf8' }).trim()
  assertSource(pin, git(['rev-parse', 'HEAD']), git(['status', '--porcelain']))
  const env = { ...process.env, NX_DAEMON: 'false', NX_NO_CLOUD: 'true', NODE_OPTIONS: '--max-old-space-size=6144' }
  execFileSync('corepack', ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'], { cwd: platform, env, stdio: 'inherit' })
  execFileSync('corepack', ['pnpm', 'exec', 'nx', 'run-many', '--target=build', '--projects=contracts,plugin-sdk',
    '--parallel=1', '--skip-nx-cache'], { cwd: platform, env, stdio: 'inherit' })
  const output = join(root, 'artifacts/host-sdk')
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
    packages.push({ name: manifest.name, version: manifest.version, archive,
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}` })
  }
  assertSource(pin, git(['rev-parse', 'HEAD']), git(['status', '--porcelain']))
  await writeFile(join(output, 'receipt.json'), JSON.stringify({ ...pin, packages,
    validation: 'paired-source-preview; not a published SDK compatibility claim' }, null, 2) + '\n')
  console.log(`Built paired Contracts and SDK from ${pin.repository}@${pin.commit}.`)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
