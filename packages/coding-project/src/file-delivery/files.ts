import { Injectable, Inject, HttpException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import {
  ProjectFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type RuntimeCapabilityRegistry, type ProjectPipelineContext
} from '@xpert-ai/plugin-sdk'
import { projectPipelineJsonSchema, type ProjectPipelineJsonValue } from '@xpert-ai/contracts'
import { canonical, digest } from '../constants'
import { FileDeliveryError, fileRefSchema, pathSchema, type FileRef, type Candidate, type Verification,
  refs, candidateSchema, verificationSchema, deliverySchema, MAX_REVIEW_BYTES, bundleSourcesSchema } from './contracts'

export const MAX_FILE = 24 * 1024 * 1024
export const MAX_TOTAL = 64 * 1024 * 1024
export const bytesHash = (buffer: Uint8Array) => createHash('sha256').update(buffer).digest('hex')
@Injectable()
export class FileDeliveryFiles {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}
  private get api() { return this.capabilities.require(ProjectFilesRuntimeCapability) }
  async archivePresent(c: ProjectPipelineContext, root: string, archive: FileRef) {
    const files = await this.api.list({ ...c, path: root + '/delivery', depth: 1 })
    return files.some(entry => entry.kind === 'file' && entry.path === archive.path && entry.size === archive.bytes)
  }
  async receiptModifiedAt(c: ProjectPipelineContext, root: string) {
    const path = root + '/sealed'
    const files = await this.api.list({ ...c, path, depth: 1 })
    return files.find(entry => entry.kind === 'file' && entry.path === path + '/delivery.json')?.updatedAt ?? null
  }
  async read(c: ProjectPipelineContext, path: string, limit = MAX_FILE) {
    pathSchema.parse(path)
    const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const entries = await this.api.list({ ...c, path: parent, depth: 1 })
    const entry = entries.find(item => item.path === path && item.kind === 'file')
    if (entry && entry.size > limit) throw new FileDeliveryError('file_too_large', `${path} exceeds ${limit} bytes`)
    const file = await this.api.read({ ...c, path })
    if (file.buffer.length > limit) throw new FileDeliveryError('file_too_large', `${path} exceeds ${limit} bytes`)
    if (bytesHash(file.buffer) !== file.sha256) throw new FileDeliveryError('file_hash_mismatch')
    return file
  }
  private async readSealed(c: ProjectPipelineContext, path: string, limit: number) {
    try { return await this.read(c, path, limit) }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        throw new FileDeliveryError('sealed_file_missing')
      throw error
    }
  }
  async requirement(c: ProjectPipelineContext, path: string): Promise<FileRef> {
    const file = await this.readSealed(c, path, 128 * 1024)
    return { path, bytes: file.buffer.length, sha256: file.sha256 }
  }
  async verified(c: ProjectPipelineContext, reference: FileRef) {
    const ref = fileRefSchema.parse({ path: reference.path, sha256: reference.sha256, bytes: reference.bytes })
    const file = await this.readSealed(c, ref.path, ref.bytes)
    if (file.sha256 !== ref.sha256 || file.buffer.length !== ref.bytes)
      throw new FileDeliveryError('sealed_file_changed', `File changed after sealing: ${ref.path}`)
    return file.buffer
  }
  async verifyCandidate(c: ProjectPipelineContext, root: string, candidate: Candidate) {
    if (candidate.candidateDigest !== digest({ files: candidate.files, bundle: candidate.bundle }))
      throw new FileDeliveryError('file_candidate_digest_mismatch')
    if (candidate.report.path !== `${root}/candidate/report.md` ||
      (candidate.bundle && candidate.bundle.path !== `${root}/candidate/review-bundle.json`) ||
      candidate.files.some(file => !file.path.startsWith(`${root}/candidate/files/`)))
      throw new FileDeliveryError('file_candidate_path_mismatch')
    await this.verified(c, candidate.report)
    for (const file of candidate.files) await this.verified(c, file)
    if (candidate.bundle) await this.verified(c, candidate.bundle)
  }
  async verifyChecks(c: ProjectPipelineContext, root: string, report: Verification) {
    if (report.decision === 'pass' && !report.evidence.length)
      throw new FileDeliveryError('file_verification_evidence_required')
    for (const file of report.evidence) {
      if (!file.path.startsWith(`${root}/sealed/checks/`) || file.bytes > 256 * 1024)
        throw new FileDeliveryError('file_verification_evidence_scope')
      await this.verified(c, file)
    }
  }
  // A sealed manifest protects its references. The referenced Project files remain editable.
  async verifyOutput(c: ProjectPipelineContext, operationId: string, root: string, schema: string, value: ProjectPipelineJsonValue) {
    if (schema === refs.candidateSchema) {
      const candidate = candidateSchema.parse(value)
      if (candidate.operationId !== operationId) throw new FileDeliveryError('file_evidence_invalid')
      await this.verifyCandidate(c, root, candidate)
    } else if (schema === refs.verificationSchema) {
      const report = verificationSchema.parse(value)
      if (report.operationId !== operationId) throw new FileDeliveryError('file_evidence_invalid')
      await this.verifyChecks(c, root, report)
    } else if (schema === refs.deliverySchema) {
      const receipt = deliverySchema.parse(value)
      if (receipt.operationId !== operationId) throw new FileDeliveryError('file_evidence_invalid')
      for (const file of receipt.files) {
        if (!file.path.startsWith(`${root}/delivery/`)) throw new FileDeliveryError('file_evidence_invalid')
        await this.verified(c, file)
      }
    }
  }
  // A pinned manifest can declare an impossible size. Never fetch such a file.
  // All other rejections require verified bytes. Storage and digest errors propagate unchanged.
  async checkReviewBundle(c: ProjectPipelineContext, ref: FileRef) {
    if (ref.bytes > MAX_REVIEW_BYTES) return { ok: false, code: 'file_review_bundle_too_large' } as const
    const bytes = await this.verified(c, ref)
    let value: unknown
    try { value = JSON.parse(bytes.toString('utf8')) }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return { ok: false, code: 'file_review_bundle_invalid' } as const
    }
    const result = bundleSourcesSchema.safeParse(value)
    if (!result.success) return { ok: false, code: 'file_review_bundle_invalid' } as const
    const { files, sources } = result.data
    const names = new Set(files.map(file => file.filename))
    if (names.size !== files.length) return { ok: false, code: 'file_review_bundle_invalid' } as const
    if (names.size !== sources.length || new Set(sources.map(source => source.path)).size !== sources.length ||
      sources.some(source => !names.has(source.path)))
      return { ok: false, code: 'file_review_sources_invalid' } as const
    return { ok: true, data: result.data } as const
  }
  async reviewBundle(c: ProjectPipelineContext, ref: FileRef) {
    const result = await this.checkReviewBundle(c, ref)
    if (!result.ok) throw new FileDeliveryError(result.code)
    return result.data
  }
  async json(c: ProjectPipelineContext, ref: FileRef, schemaRef?: string): Promise<ProjectPipelineJsonValue> {
    if (schemaRef === refs.reviewBundle) return this.reviewBundle(c, ref)
    return projectPipelineJsonSchema.parse(JSON.parse((await this.verified(c, ref)).toString('utf8')))
  }
  async put(c: ProjectPipelineContext, path: string, buffer: Buffer, conflictCode?: string): Promise<FileRef> {
    pathSchema.parse(path)
    if (buffer.length > MAX_FILE) throw new FileDeliveryError('file_too_large')
    const slash = path.lastIndexOf('/')
    if (slash >= 0) await this.api.mkdir({ ...c, path: path.slice(0, slash) })
    const sha256 = bytesHash(buffer)
    try { await this.api.write({ ...c, path, buffer, expectedHash: null }) }
    catch (error) {
      if (error instanceof HttpException && [401, 403].includes(error.getStatus())) throw error
      const current = await this.api.read({ ...c, path }).catch(() => { throw error })
      if (current.sha256 !== sha256 || !current.buffer.equals(buffer)) {
        if (conflictCode && bytesHash(current.buffer) === current.sha256) throw new FileDeliveryError(conflictCode)
        throw error
      }
    }
    return { path, sha256, bytes: buffer.length }
  }
  async putJson(c: ProjectPipelineContext, path: string, value: ProjectPipelineJsonValue) {
    return this.put(c, path, Buffer.from(canonical(value)))
  }
  async copy(c: ProjectPipelineContext, source: FileRef, destination: string) {
    return this.put(c, destination, await this.verified(c, source))
  }
}
