import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { root } from './packages.mjs'

// Only tracked files belong in public guides. Local plans and
// acceptance notes may exist on a developer's machine and be absent in CI.
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
const paths = new Set(['.'])
for (const file of files) {
  if (!existsSync(join(root, file))) continue
  for (let path = file; !paths.has(path); path = posix.dirname(path)) paths.add(path)
}

const guides = files.filter(file => /^(?:README(?:\.zh-CN)?\.md|docs\/README\.md|docs\/features\/.+\.md|packages\/[^/]+\/README\.md)$/.test(file))
let checked = 0
for (const file of guides) {
  const lines = readFileSync(join(root, file), 'utf8').split(/\r?\n/)
  let fenceEnd
  for (const [i, line] of lines.entries()) {
    if (fenceEnd) {
      if (fenceEnd.test(line)) fenceEnd = undefined
      continue
    }
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    if (fence) {
      fenceEnd = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`)
      continue
    }

    // Check paths of inline links and images. Fragment IDs depend on the renderer.
    for (const [, href] of line.matchAll(/\]\(([^\s)]+)\)/g)) {
      const [path] = href.split(/[?#]/)
      if (!path || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(path)) continue
      checked++
      try {
        const decoded = decodeURIComponent(path)
        const target = posix.join(posix.dirname(file), decoded).replace(/\/$/, '')
        if (!posix.isAbsolute(decoded) && paths.has(target)) continue
      } catch (error) {
        if (!(error instanceof URIError)) throw error
      }
      console.error(`${file}:${i + 1} Missing or invalid tracked link target: ${href}`)
      process.exitCode = 1
    }
  }
}
console.log(`Checked ${checked} local links in ${guides.length} guides.`)
