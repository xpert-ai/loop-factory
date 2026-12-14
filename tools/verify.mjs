import { plugins, root, run } from './packages.mjs'
import { join, relative } from 'node:path'
import { readFile } from 'node:fs/promises'

run(process.execPath, ['tools/check-doc-links.mjs'])
run(process.execPath, ['tools/brand.mjs', '--check'])
run('corepack', ['pnpm', '--filter', 'plugin-dev-harness', 'run', 'build'])
for (const { directory, manifest } of await plugins()) {
  run(process.execPath, ['tools/check-plugin-metadata.mjs', '--package', relative(root, directory)])
  run(process.execPath, ['tools/plugin-dev-harness/dist/index.js', '--workspace', directory, '--plugin', join(directory, manifest.main)])
  if (manifest.scripts?.['verify:dist']) run('corepack', ['pnpm', 'run', 'verify:dist'], directory)
  try {
    const portable = JSON.parse(await readFile(join(directory, '.xpertai-plugin/plugin.json'), 'utf8'))
    if (portable.name !== manifest.name || portable.version !== manifest.version) throw Error(`Manifest mismatch: ${manifest.name}`)
  } catch (error) { if (error.code !== 'ENOENT') throw error }
}
console.log('Plugin metadata, lifecycle and generated assets verified.')
