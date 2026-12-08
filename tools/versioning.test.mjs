import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const require = createRequire(import.meta.url)
test('Changesets bumps only the product; SOPs and runtime have no independent releases', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'loopfactory-version-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, '.changeset'))
  const config = JSON.parse(await readFile(new URL('../.changeset/config.json', import.meta.url)))
  assert.deepEqual(config.fixed, [])
  assert.deepEqual(config.linked, [])
  await writeFile(join(cwd, '.changeset/config.json'), JSON.stringify(config))
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ name: 'fixture', private: true }))
  await writeFile(join(cwd, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n')
  for (const name of ['loopfactory', 'coding-project', 'code-review', 'coding-runtimes', 'software-delivery', 'shadcn-ui']) {
    const source = JSON.parse(await readFile(new URL(`../packages/${name}/package.json`, import.meta.url)))
    await mkdir(join(cwd, 'packages', name), { recursive: true })
    await writeFile(join(cwd, 'packages', name, 'package.json'), JSON.stringify({ name: source.name, version: '0.1.0', private: source.private }))
  }
  await mkdir(join(cwd, 'packages/harness'))
  await writeFile(join(cwd, 'packages/harness/package.json'), JSON.stringify({ name: 'plugin-dev-harness', private: true, version: '0.1.0' }))
  await writeFile(join(cwd, '.changeset/update.md'), '---\n"@xpert-ai/plugin-loopfactory": minor\n---\n\nOne product release.\n')
  execFileSync(process.execPath, [join(dirname(require.resolve('@changesets/cli/package.json')), 'bin.js'), 'version'], { cwd, stdio: 'pipe' })
  for (const name of ['loopfactory', 'coding-project', 'code-review', 'coding-runtimes', 'software-delivery']) {
    const manifest = JSON.parse(await readFile(join(cwd, 'packages', name, 'package.json')))
    assert.equal(manifest.version, name === 'loopfactory' ? '0.2.0' : '0.1.0')
  }
})
