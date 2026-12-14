import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const source = resolve(root, 'remote-components/delivery-files/src')
const output = resolve(root, 'dist/remote-components/delivery-files')
const assets = async () => Promise.all(['app.js', 'app.css', 'SHADCN-LICENSE'].map(file => readFile(resolve(output, file))))
await mkdir(output, { recursive: true })
const previous = process.argv.includes('--check') && await assets()
await build({
  entryPoints: [resolve(source, 'main.tsx')], outfile: resolve(output, 'app.js'),
  bundle: true, platform: 'browser', format: 'iife', target: 'es2022', jsx: 'automatic', minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'inline',
  alias: { react: require.resolve('react'), 'react-dom': require.resolve('react-dom'),
    'react-dom/client': require.resolve('react-dom/client'), 'react/jsx-runtime': require.resolve('react/jsx-runtime') }
})
const tailwind = dirname(require.resolve('@tailwindcss/cli/package.json'))
execFileSync(process.execPath, [resolve(tailwind, 'dist/index.mjs'), '-i', resolve(source, 'styles.css'),
  '-o', resolve(output, 'app.css'), '--minify'], { cwd: root, stdio: 'inherit' })
await writeFile(resolve(output, 'SHADCN-LICENSE'), await readFile(resolve(root, '../shadcn-ui/LICENSE')))
if (previous && (await assets()).some((value, i) => !value.equals(previous[i])))
  throw Error('Stale delivery file view assets. Rebuild the Coding Project module.')
