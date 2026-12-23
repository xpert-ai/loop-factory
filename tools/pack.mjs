import { plugins, root, run } from './packages.mjs'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { packSops } from './pack-sops.mjs'
import { assertPackageNames, packageNames, assertAdapterFiles } from './release.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const output = join(root, 'artifacts')
await mkdir(output, { recursive: true })
const packages = []
const sops = []
const workspace = await plugins()
assertPackageNames(workspace)
for (const { directory, manifest } of workspace) {
  run('corepack', ['pnpm', '--config.pnpmfile=' + join(root, 'tools/pack-manifest.mjs'), 'pack', '--pack-destination', output], directory)
  const file = join(output, `${manifest.name.replace('@', '').replace('/', '-')}-${manifest.version}.tgz`)
  const packed = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], { encoding: 'utf8' }))
  if (packed.name !== manifest.name || packed.version !== manifest.version) throw Error('Packed metadata mismatch')
  const entries = execFileSync('tar', ['-tf', file], { encoding: 'utf8' }).split('\n')
  if (!entries.includes(`package/${manifest.main.replace(/^\.\//, '')}`)) throw Error(`Missing runtime: ${manifest.name}`)
  if (!entries.includes('package/LICENSE')) throw Error(`Missing license: ${manifest.name}`)
  if (entries.some(name => name.includes('node_modules/'))) throw Error('node_modules must not be packed')
  const dependencies = { ...packed.dependencies, ...packed.optionalDependencies, ...packed.peerDependencies }
  if (Object.values(dependencies).some(value => /^(workspace:|file:|link:)/.test(value)))
    throw Error('Published runtime dependencies must not reference the workspace')
  packages.push({ name: manifest.name, version: manifest.version, file: relative(root, file), sha256: createHash('sha256').update(await readFile(file)).digest('hex') })
  if (manifest.name === packageNames['loopfactory-computer']) {
    assertAdapterFiles(entries)
    continue
  }
  // Only the main plugin owns the SOP bundle, skills and private modules.
  for (const resource of ['skills/coding-project-delivery/SKILL.md', 'skills/cloud-project-delivery/SKILL.md',
    'plugin.json', 'THIRD-PARTY-NOTICES.md', 'licenses/AGPL-3.0.txt',
    'modules/coding-runtimes/dist/extensions/provider.js', 'modules/coding-runtimes/dist/extensions/provider.d.ts',
    'modules/coding-runtimes/dist/codex.js', 'modules/coding-runtimes/dist/remote-components/accounts/app.js',
    'modules/code-review/dist/remote-components/code-review/app.js', 'modules/software-delivery/dist/remote/results.js',
    'modules/coding-project/dist/src/file-delivery/pipeline.js'])
    if (!entries.includes(`package/${resource}`)) throw Error(`Missing bundled resource: ${resource}`)
  const sopRoot = join(directory, 'sops')
  const sopManifest = JSON.parse(await readFile(join(sopRoot, 'plugin.json'), 'utf8'))
  const files = []
  async function collect(prefix = '') {
    for (const entry of await readdir(join(sopRoot, prefix), { withFileTypes: true })) {
      const path = [prefix, entry.name].filter(Boolean).join('/')
      if (entry.isDirectory()) await collect(path)
      else if (entry.isFile()) files.push(path)
      else throw Error(`Unsupported SOP resource: ${path}`)
    }
  }
  await collect()
  for (const path of files) {
    if (!entries.includes(`package/sops/${path}`)) throw Error(`Missing bundled SOP resource: ${path}`)
  }
  const archive = join(output, `${sopManifest.name}-${sopManifest.version}.zip`)
  await packSops(sopRoot, archive, files)
  sops.push({ name: sopManifest.name, version: sopManifest.version, file: relative(root, archive),
    sha256: createHash('sha256').update(await readFile(archive)).digest('hex') })
}
await writeFile(join(output, 'manifest.json'), JSON.stringify({ packages, sops }, null, 2) + '\n')
console.log(`Packed ${packages.length} plugins and ${sops.length} SOP bundles with SHA-256 receipts.`)
