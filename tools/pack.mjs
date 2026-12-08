import { plugins, root, run } from './packages.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const output = join(root, 'artifacts')
await mkdir(output, { recursive: true })
const packages = []
for (const { directory, manifest } of await plugins()) {
  run('corepack', ['pnpm', 'pack', '--pack-destination', output], directory)
  const file = join(output, `${manifest.name.replace('@', '').replace('/', '-')}-${manifest.version}.tgz`)
  const packed = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], { encoding: 'utf8' }))
  if (packed.name !== manifest.name || packed.version !== manifest.version) throw Error('Packed metadata mismatch')
  const entries = execFileSync('tar', ['-tf', file], { encoding: 'utf8' }).split('\n')
  if (!entries.includes(`package/${manifest.main.replace(/^\.\//, '')}`)) throw Error(`Missing runtime: ${manifest.name}`)
  if (!entries.includes('package/LICENSE')) throw Error(`Missing license: ${manifest.name}`)
  if (entries.some(name => name.includes('node_modules/'))) throw Error('node_modules must not be packed')
  if (Object.values(packed.dependencies ?? {}).some(value => /^(workspace:|file:|link:)/.test(value)))
    throw Error('Published runtime dependencies must not reference the workspace')
  for (const resource of ['skills/coding-project-delivery/SKILL.md', 'skills/cloud-project-delivery/SKILL.md',
    'THIRD-PARTY-NOTICES.md', 'licenses/AGPL-3.0.txt',
    'modules/coding-runtimes/dist/codex.js', 'modules/coding-runtimes/dist/remote-components/accounts/app.js',
    'modules/code-review/dist/remote-components/code-review/app.js', 'modules/software-delivery/dist/remote/results.js',
    'modules/coding-project/dist/src/file-delivery/pipeline.js'])
    if (!entries.includes(`package/${resource}`)) throw Error(`Missing bundled resource: ${resource}`)
  packages.push({ name: manifest.name, version: manifest.version, file: relative(root, file), sha256: createHash('sha256').update(await readFile(file)).digest('hex') })
}
await writeFile(join(output, 'manifest.json'), JSON.stringify({ packages }, null, 2) + '\n')
console.log(`Packed ${packages.length} plugins with SHA-256 receipts.`)
