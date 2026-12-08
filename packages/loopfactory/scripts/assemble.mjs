// Vendor compiled internal modules, preserving Node module boundaries and decorator metadata.
// Runtime dependencies stay external and are declared once by the public package.
import { readFile, writeFile, mkdir, cp, rm, readdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative, dirname } from 'node:path'
const root = fileURLToPath(new URL('..', import.meta.url))
export const moduleNames = ['coding-runtimes', 'coding-project', 'code-review', 'software-delivery']
const check = process.argv.includes('--check')
const replacements = []
const comparisons = []
const notices = ['# Bundled components', '', 'LoopFactory includes the following components under their existing licenses. See each module LICENSE and the source repository https://github.com/xpert-ai/loop-factory. No upstream component is relicensed.', '']
if (!check) await rm(join(root, 'modules'), { recursive: true, force: true })
for (const name of moduleNames) {
  const source = join(root, '..', name), destination = join(root, 'modules', name)
  const manifest = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'))
  replacements.push([manifest.name, join(destination, manifest.main)])
  for (const [key, value] of Object.entries(manifest.exports ?? {})) {
    if (key === '.' || typeof value !== 'object' || !value.types) continue
    replacements.push([manifest.name + key.slice(1), join(destination, value.types)])
  }
  for (const resource of ['dist', 'assets', 'skills', 'migrations', 'scripts/export-local-review.mjs', 'bin', 'blueprints', 'LICENSE', 'README.md']) {
    try {
      const sourceFiles = (await stat(join(source, resource))).isFile() ? [join(source, resource)] : await files(join(source, resource))
      for (const file of sourceFiles) comparisons.push([file, join(destination, relative(source, file))])
    } catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  if (check) {
    const copied = JSON.parse(await readFile(join(destination, 'package.json'), 'utf8'))
    if (copied.name !== manifest.name || copied.version !== manifest.version) throw Error(`Stale module: ${name}`)
    await readFile(join(destination, manifest.main))
  } else {
    await mkdir(destination, { recursive: true })
    // Assets are relative to the original module's compiled entry; preserve their paths.
    for (const path of ['dist', 'assets', 'skills', 'migrations', 'scripts/export-local-review.mjs', 'bin', 'blueprints', 'LICENSE', 'README.md']) {
      try { await cp(join(source, path), join(destination, path), { recursive: true }) }
      catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    const { dependencies, peerDependencies, devDependencies, scripts, ...metadata } = manifest
    await writeFile(join(destination, 'package.json'), JSON.stringify({ ...metadata, private: true }, null, 2) + '\n')
  }
  await readFile(join(destination, 'LICENSE'))
  notices.push(`- ${manifest.name}: ${manifest.license ?? 'AGPL-3.0'}; modules/${name}/LICENSE`)
}
async function files(directory) {
  const result = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) result.push(...await files(path))
    else result.push(path)
  }
  return result
}
function rewrite(source, path) {
  for (const [name, target] of replacements) {
    let entry = relative(dirname(path), target).split('\\').join('/')
    if (!entry.startsWith('.')) entry = './' + entry
    source = source.replaceAll(`'${name}'`, `'${entry}'`).replaceAll(`"${name}"`, `"${entry}"`)
  }
  return source
}
for (const path of [...await files(join(root, 'dist')), ...await files(join(root, 'modules'))]) {
  if (!/\.(?:js|ts)$/.test(path)) continue
  let source = await readFile(path, 'utf8')
  source = rewrite(source, path)
  if (!check) await writeFile(path, source)
  else if (source !== await readFile(path, 'utf8')) throw Error(`Unassembled import: ${relative(root, path)}`)
}
if (check) for (const [source, destination] of comparisons) {
  let expected = await readFile(source)
  if (/\.(?:js|ts)$/.test(source)) expected = Buffer.from(rewrite(expected.toString('utf8'), destination))
  if (!expected.equals(await readFile(destination))) throw Error(`Stale bundled resource: ${relative(root, destination)}`)
}
// Host skill discovery starts at the installed plugin root.
const skillSource = join(root, '../coding-project/skills'), skillDestination = join(root, 'skills')
if (!check) {
  await rm(skillDestination, { recursive: true, force: true })
  await cp(skillSource, skillDestination, { recursive: true })
} else for (const path of await files(skillSource)) {
  if (!(await readFile(path)).equals(await readFile(join(skillDestination, relative(skillSource, path)))))
    throw Error(`Stale bundled skill: ${relative(skillSource, path)}`)
}
if (!check) {
  await mkdir(join(root, 'licenses'), { recursive: true })
  await cp(join(root, '../code-review/LICENSE'), join(root, 'licenses/AGPL-3.0.txt'))
  await writeFile(join(root, 'THIRD-PARTY-NOTICES.md'), notices.join('\n') + '\n')
}
console.log(`LoopFactory: ${check ? 'checked' : 'assembled'} ${moduleNames.length} internal modules`)
