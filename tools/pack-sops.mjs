import { execFileSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, rename, rm, utimes } from 'node:fs/promises'
import { dirname, join } from 'node:path'

// Info-ZIP -X still stores DOS local time and Unix permissions. Normalize copies
// only, then replace the archive so a previous build cannot contribute stale files.
export async function packSops(root, archive, files) {
  const stage = await mkdtemp(join(dirname(archive), '.pack-sops-'))
  const time = new Date('2000-01-01T00:00:00Z')
  try {
    const input = join(stage, 'input')
    for (const name of files) {
      const target = join(input, name)
      await mkdir(dirname(target), { recursive: true })
      await copyFile(join(root, name), target)
      await chmod(target, 0o644)
      await utimes(target, time, time)
    }
    const zip = join(stage, 'bundle.zip')
    execFileSync('zip', ['-X', '-q', '-MM', '-nw', zip, '--', ...files.toSorted()], {
      cwd: input, env: { ...process.env, TZ: 'UTC', ZIPOPT: '' }
    })
    await rename(zip, archive)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}
