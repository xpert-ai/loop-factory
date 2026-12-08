// Paired-source preview only. No version is invented and no SDK source alias is installed.
import { execFileSync } from 'node:child_process'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { root } from './packages.mjs'
const platform = process.argv[2] && resolve(process.argv[2])
if (!platform) throw Error('Usage: node tools/prepare-host-sdk.mjs /absolute/path/to/xpert-worktree')
const packageRoot = join(platform, 'packages/plugin-sdk')
const manifest = JSON.parse(await readFile(join(packageRoot, 'dist/package.json'), 'utf8'))
if (manifest.name !== '@xpert-ai/plugin-sdk') throw Error('Build the selected platform SDK first.')
const output = join(root, 'artifacts/host-sdk'); await mkdir(output, { recursive: true })
execFileSync('corepack', ['pnpm', 'pack', '--pack-destination', output], { cwd: packageRoot, stdio: 'inherit' })
const archive = `xpert-ai-plugin-sdk-${manifest.version}.tgz`
const receipt = { sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: platform, encoding: 'utf8' }).trim(),
  version: manifest.version, archive, sha256: createHash('sha256').update(await readFile(join(output, archive))).digest('hex'),
  validation: 'paired-source-preview; not a published SDK compatibility claim' }
await writeFile(join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
console.log('Prepared the local SDK archive and provenance receipt. This archive is for source preview only.')
