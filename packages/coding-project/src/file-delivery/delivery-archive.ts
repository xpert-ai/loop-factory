import { posix } from 'node:path'
import { zip, type Zippable } from 'fflate'
import { z } from 'zod/v3'
import type { ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import { FileDeliveryError, type FileRef, pathSchema } from './contracts'
import { MAX_FILE, MAX_TOTAL, type FileDeliveryFiles } from './files'

type Item = FileRef & { kind: 'source' | 'test' | 'package' | 'report' }
const options = z.object({
  deliveryFormat: z.enum(['zip_and_files', 'zip', 'files']).default('zip_and_files'),
  archiveContents: z.array(z.enum(['source', 'test', 'report'])).max(3).default(['source', 'test', 'report'])
})

// ZIP entries are relative to the package root. Reject ambiguous names on case-insensitive extractors.
function entryPath(directory: string, file: Item) {
  const prefix = directory + (file.kind === 'report' ? '' : 'files/')
  if (!file.path.startsWith(prefix)) throw new FileDeliveryError('file_archive_path_invalid')
  const name = pathSchema.parse(file.path.slice(prefix.length))
  if (name.split('/').some(part => /[<>:"|?*]|[. ]$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)))
    throw new FileDeliveryError('file_archive_path_invalid')
  return name
}

export async function deliveryArtifacts(store: FileDeliveryFiles, context: ProjectPipelineContext, directory: string,
  files: Item[], parameters: Record<string, unknown>) {
  const { deliveryFormat, archiveContents } = options.parse(parameters)
  if (deliveryFormat === 'files') return files
  const entries: Zippable = Object.create(null)
  const paths = new Set<string>()
  const directories = new Set<string>()
  const packages = files.filter(file => file.kind === 'package')
  if (!packages.length) throw new FileDeliveryError('file_archive_package_missing')
  let total = 0
  for (const file of files) {
    if (file.kind !== 'package' && !archiveContents.includes(file.kind)) continue
    const name = entryPath(directory, file)
    const key = name.normalize('NFC').toLowerCase()
    if (paths.has(key) || directories.has(key)) throw new FileDeliveryError('file_archive_path_conflict')
    for (let parent = posix.dirname(key); parent !== '.'; parent = posix.dirname(parent)) {
      if (paths.has(parent)) throw new FileDeliveryError('file_archive_path_conflict')
      directories.add(parent)
    }
    paths.add(key)
    total += file.bytes
    if (total > MAX_TOTAL + 2 * MAX_FILE) throw new FileDeliveryError('file_archive_too_large')
    const bytes = await store.verified(context, file)
    entries[name] = [new Uint8Array(bytes), { level: file.kind === 'package' ? 0 : 6 }]
  }
  // A repeated export after a lost response must produce exactly the same bytes, including timestamps.
  const bytes = await new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, { mtime: new Date(2000, 0, 1) }, (error, data) => error ? reject(error) : resolve(data)))
  if (bytes.length > MAX_FILE) throw new FileDeliveryError('file_archive_too_large', 'ZIP exceeds the 24 MiB delivery file limit.')
  const stem = packages.length === 1 ? posix.basename(packages[0].path).replace(/\.(?:tar\.gz|tgz|zip)$/i, '') : ''
  const name = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,150}$/.test(stem) ? stem : 'delivery'
  const archive = { ...await store.put(context, directory + name + '-delivery.zip', Buffer.from(bytes)), kind: 'archive' as const }
  await store.verified(context, archive)
  return deliveryFormat === 'zip' ? [archive] : [archive, ...files]
}
