import { z } from 'zod/v3'
import { request } from '@xpert-ai/plugin-sdk/remote-component'

const pageSchema = z.object({
  page: z.number().int().positive(), pageSize: z.number().int().positive(), total: z.number().int().positive(),
  meta: z.object({ operationId: z.string().uuid(), summary: z.string(), acceptance: z.literal('agent-report-only') }),
  items: z.array(z.object({
    path: z.string().min(1), kind: z.enum(['source', 'test', 'package', 'report', 'archive']),
    targetId: z.string(), bytes: z.number().int().nonnegative(), sha256: z.string().regex(/^[a-f0-9]{64}$/)
  })).min(1)
})
export type DeliveryPage = z.infer<typeof pageSchema>
type FileItem = DeliveryPage['items'][number]

export class DeliveryMismatch extends Error {}

export async function loadPage(selectionId: string, page: number) {
  const value = pageSchema.parse(await request('requestData', { query: { selectionId, page } }))
  const offset = (page - 1) * value.pageSize
  if (value.meta.operationId !== selectionId || value.page !== page ||
      value.items.length !== Math.min(value.pageSize, value.total - offset) ||
      value.items.some((file, i) => file.targetId !== selectionId + ':' + (offset + i)))
    throw Error('delivery_mismatch')
  return value
}

// The host reads the authorized file. Keep the returned bytes inside this frame and never navigate to file content.
export async function download(file: FileItem, signal: AbortSignal) {
  const grant = z.object({ fileName: z.string().min(1), url: z.string() }).parse(await request('requestFileAccess',
    { purpose: 'download', fileKey: 'delivery-file', targetId: file.targetId }))
  signal.throwIfAborted()
  const comma = grant.url.indexOf(',')
  if (grant.fileName !== file.path.split('/').pop()?.trim() ||
      !/^data:application\/octet-stream(?:;charset=[\w-]+)?;base64$/i.test(grant.url.slice(0, comma)))
    throw Error('delivery_type_mismatch')
  const binary = atob(grant.url.slice(comma + 1))
  if (binary.length !== file.bytes) throw new DeliveryMismatch('delivery_size_mismatch')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  signal.throwIfAborted()
  if (Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== file.sha256)
    throw new DeliveryMismatch('delivery_digest_mismatch')
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
  link.href = url
  link.download = grant.fileName
  try {
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
