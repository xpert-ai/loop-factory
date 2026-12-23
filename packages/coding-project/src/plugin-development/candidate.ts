import { basename } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Parser } from 'tar'
import { z } from 'zod/v3'
import { projectPluginDeploymentRequestSchema } from '@xpert-ai/contracts'
import { ArtifactsRuntimeCapability, ArtifactContentRuntimeCapability, type ProjectPipelineOperationContext } from '@xpert-ai/plugin-sdk'
import { PLUGIN_NAME } from '../constants'
import { hashSchema } from '../schemas'
import { FileDeliveryError, type Candidate } from '../file-delivery/contracts'
import { MAX_TOTAL, bytesHash } from '../file-delivery/files'
import type { FileDeliveryStore } from '../file-delivery/store'

export const options = z.object({
  hostMode: z.enum(['install', 'replace', 'local']), allowRestart: z.boolean(),
  publishTo: z.array(z.enum(['git', 'npm'])).max(2)
})
export const planSchema = z.object({
  request: projectPluginDeploymentRequestSchema, candidateDigest: hashSchema,
  operationId: z.string().uuid(), implementation: z.string().uuid(), private: z.boolean(),
  options, git: z.string().nullable(), npm: z.string().nullable()
}).strict()
export type PluginPlan = z.infer<typeof planSchema>
export type Channel = 'git' | 'npm'
export const publicationSchema = z.object({
  channel: z.enum(['git', 'npm']), target: z.string().min(1), candidateDigest: hashSchema,
  revision: z.string().min(1).max(240)
}).strict()

// Inspect bytes only. Host deployment performs its own package, publisher and scope checks.
export async function inspectPackage(buffer: Buffer) {
  if (buffer[0] !== 0x1f || buffer[1] !== 0x8b) throw new FileDeliveryError('plugin_gzip_required')
  const archive = gunzipSync(buffer, { maxOutputLength: MAX_TOTAL })
  const chunks: Buffer[] = []
  let manifests = 0, invalid = false
  await new Promise<void>((resolve, reject) => {
    const parser = new Parser({ strict: true, onReadEntry(entry) {
      const path = entry.path.replace(/^\.\//, '')
      if (!path.startsWith('package/') || path.includes('\\') || path.split('/').includes('..') ||
        !['File', 'Directory', 'OldFile'].includes(entry.type)) invalid = true
      if (path === 'package/package.json') {
        manifests++
        if (entry.size > 512 * 1024) invalid = true
        else entry.on('data', chunk => chunks.push(chunk))
      }
      entry.resume()
    } })
    parser.on('error', reject).on('end', resolve)
    parser.end(archive)
  })
  if (invalid || manifests !== 1) throw new FileDeliveryError('plugin_invalid_archive')
  return z.object({
    name: z.string().max(214).regex(/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/),
    version: z.string().max(80).regex(/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?(?:\+[A-Za-z0-9.-]+)?$/),
    private: z.boolean().default(false),
    xpert: z.object({ plugin: z.object({ level: z.string().min(1) }).passthrough() }).passthrough()
  }).passthrough().parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}

export async function freezePackage(store: FileDeliveryStore, c: ProjectPipelineOperationContext, candidate: Candidate) {
  const parameters = options.parse(c.parameters)
  const packages = candidate.files.filter(f => f.kind === 'package')
  if (packages.length !== 1 || !packages[0].path.endsWith('.tgz')) throw new FileDeliveryError('plugin_one_tgz_required')
  const pkg = packages[0]
  const buffer = await store.files.verified(c, pkg)
  const metadata = await inspectPackage(buffer)
  const source = { pluginName: PLUGIN_NAME, resourceType: 'plugin-candidate', resourceId: c.work.operationId }
  const api = store.capabilities.require(ArtifactsRuntimeCapability)
  const artifact = await api.findArtifactBySource(source) ?? await api.createArtifact({
    source, title: basename(pkg.path), scope: { projectId: c.projectId }
  })
  if (artifact.projectId !== c.projectId) throw new FileDeliveryError('plugin_candidate_scope_mismatch')
  const workspaceFileRef = await store.capabilities.require(ArtifactContentRuntimeCapability).write({ artifactId: artifact.id, buffer })
  const { version } = await api.ensureArtifactVersion({ artifactId: artifact.id, workspaceFileRef,
    fileName: basename(pkg.path), mimeType: 'application/octet-stream', size: pkg.bytes, sha256: pkg.sha256,
    idempotencyKey: 'plugin-' + c.work.operationId })
  const request = projectPluginDeploymentRequestSchema.parse({ target: 'current-instance', artifactId: artifact.id,
    artifactVersionId: version.id, sha256: pkg.sha256, fileName: basename(pkg.path),
    packageName: metadata.name, packageVersion: metadata.version,
    allowReplace: parameters.hostMode === 'replace', allowRestart: parameters.allowRestart })
  const copy = await api.readArtifactVersion({ artifactId: artifact.id, artifactVersionId: version.id, purpose: 'copy' })
  if (copy.version.sha256 !== pkg.sha256 || bytesHash(copy.buffer) !== pkg.sha256)
    throw new FileDeliveryError('plugin_artifact_digest_mismatch')
  return { request, private: metadata.private, options: parameters, candidateDigest: candidate.candidateDigest,
    operationId: c.work.operationId, implementation: candidate.operationId }
}
