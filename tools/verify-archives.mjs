// Reproduce the selected host's production dependency boundary outside all workspaces.
// Host links match the peers supported by plugin-sdk-versioning.ts.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, mkdtemp, symlink, realpath } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { root, plugins } from './packages.mjs'
import { assertArchives, packageNames } from './release.mjs'
const platform = process.argv[2] && resolve(process.argv[2])
assert.ok(platform, 'Usage: corepack pnpm test:archive /absolute/path/to/platform')
const output = await mkdtemp(join(tmpdir(), 'loopfactory-archives-'))
const env = { ...process.env }; delete env.NODE_PATH
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' })
  if (result.status !== 0) throw Error(`${command} failed in ${cwd}\n${result.stderr}\n${result.stdout}`)
}
const { packages } = JSON.parse(await readFile(join(root, 'artifacts/manifest.json'), 'utf8'))
assertArchives(await plugins(), packages)
const selected = packages.filter(pkg => !process.argv[3] || pkg.name === process.argv[3])
assert.ok(selected.length, 'No matching plugin archive')
for (const pkg of selected) {
  const archive = join(root, pkg.file)
  assert.equal(createHash('sha256').update(await readFile(archive)).digest('hex'), pkg.sha256)
  const directory = join(output, pkg.name.split('/').at(-1)); await mkdir(directory)
  run('tar', ['-xzf', archive, '-C', directory, '--strip-components=1'], output)
  const path = join(directory, 'package.json'), original = await readFile(path, 'utf8'), manifest = JSON.parse(original)
  assert.equal(manifest.name, pkg.name)
  assert.equal(manifest.version, pkg.version)
  // The host deliberately excludes dev and peer requirements from npm resolution.
  const runtime = Object.fromEntries(Object.entries(manifest).filter(([key]) => ['name', 'version', 'type', 'main', 'module', 'exports', 'bin', 'dependencies', 'optionalDependencies', 'overrides', 'engines', 'os', 'cpu'].includes(key)))
  await writeFile(path, JSON.stringify(runtime))
  try { run('npm', ['install', '--omit=dev', '--omit=peer', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund', '--package-lock=false'], directory) }
  finally { await writeFile(path, original) }
  for (const peer of ['@xpert-ai/plugin-sdk', '@xpert-ai/contracts', 'typeorm', '@nestjs/typeorm', '@nestjs/common', '@nestjs/core']) {
    if (!manifest.peerDependencies?.[peer]) continue
    const target = join(directory, 'node_modules', peer); await mkdir(dirname(target), { recursive: true })
    let hostPath
    try { hostPath = await realpath(join(platform, 'node_modules', peer)) }
    catch (error) {
      if (error.code !== 'ENOENT' || !['@xpert-ai/plugin-sdk', '@xpert-ai/contracts'].includes(peer)) throw error
      hostPath = await realpath(join(platform, 'packages', peer.split('/')[1], 'dist'))
    }
    assert.equal(JSON.parse(await readFile(join(hostPath, 'package.json'), 'utf8')).name, peer)
    await symlink(hostPath, target, 'junction')
  }
  run(process.execPath, [join(root, 'tools/plugin-dev-harness/dist/index.js'), '--workspace', platform, '--plugin', join(directory, manifest.main)], root)
  if (pkg.name === packageNames.loopfactory) await verifyProduct(directory, manifest)
  else run(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict'
    import { NativeCodexFiles, PlatformCodexFiles } from './dist/index.js'
    assert.equal(new NativeCodexFiles().descriptor.runtime.reference, 'managed-codex-native')
    assert.equal(new PlatformCodexFiles().descriptor.runtime.reference, 'managed-codex-computer')
  `], directory)
  console.log(JSON.stringify({ name: pkg.name, version: pkg.version, sha256: pkg.sha256, loaded: true }))
}
console.log(`Verified isolated archive imports and lifecycles in ${output}`)

async function verifyProduct(directory, manifest) {
  const bundle = JSON.parse(await readFile(join(directory, 'plugin.json'), 'utf8'))
  assert.equal(bundle.name, manifest.name)
  assert.equal(bundle.version, manifest.version)
  assert.equal(bundle.skills, './skills')
  for (const skill of ['coding-project-delivery', 'cloud-project-delivery'])
    assert((await readFile(join(directory, bundle.skills, skill, 'SKILL.md'), 'utf8')).length > 0)
  run(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
    const esm = await import('@xpert-ai/plugin-loopfactory/contracts');
    const cjs = createRequire(process.cwd() + '/package.json')('@xpert-ai/plugin-loopfactory/contracts');
    assert.equal(esm.CodingIntegrationsCapability.id, cjs.CodingIntegrationsCapability.id);
    const extensions = await import('@xpert-ai/plugin-loopfactory/extensions');
    assert.equal(typeof extensions.CodingContributionProvider, 'function');
  `], directory)
  const consumer = join(directory, 'consumer.mts')
  await writeFile(consumer, `import type { CodingContribution } from '@xpert-ai/plugin-loopfactory/contracts';
import { CodingContributionProvider } from '@xpert-ai/plugin-loopfactory/extensions';
let contribution: CodingContribution | undefined; void contribution; void CodingContributionProvider;
`)
  run(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--skipLibCheck',
    '--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', consumer], directory)
}
