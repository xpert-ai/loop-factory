import { Injectable, Inject } from '@nestjs/common'
import { createHash } from 'node:crypto'
import {
  ProjectFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type RuntimeCapabilityRegistry, type ProjectPipelineContext
} from '@xpert-ai/plugin-sdk'
import { projectPipelineJsonSchema, type ProjectPipelineJsonValue } from '@xpert-ai/contracts'
import { canonical } from '../constants'
import { FileDeliveryError, fileRefSchema, pathSchema, type FileRef } from './contracts'

export const MAX_FILE = 24 * 1024 * 1024
export const MAX_TOTAL = 64 * 1024 * 1024
export const bytesHash = (buffer: Uint8Array) => createHash('sha256').update(buffer).digest('hex')
@Injectable()
export class FileDeliveryFiles {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}
  private get api() { return this.capabilities.require(ProjectFilesRuntimeCapability) }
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
  async verified(c: ProjectPipelineContext, reference: FileRef) {
    const ref = fileRefSchema.parse({ path: reference.path, sha256: reference.sha256, bytes: reference.bytes })
    const file = await this.read(c, ref.path, ref.bytes)
    if (file.sha256 !== ref.sha256 || file.buffer.length !== ref.bytes)
      throw new FileDeliveryError('sealed_file_changed', `File changed after sealing: ${ref.path}`)
    return file.buffer
  }
  async json(c: ProjectPipelineContext, ref: FileRef): Promise<ProjectPipelineJsonValue> {
    return projectPipelineJsonSchema.parse(JSON.parse((await this.verified(c, ref)).toString('utf8')))
  }
  async put(c: ProjectPipelineContext, path: string, buffer: Buffer): Promise<FileRef> {
    pathSchema.parse(path)
    if (buffer.length > MAX_FILE) throw new FileDeliveryError('file_too_large')
    const slash = path.lastIndexOf('/')
    if (slash >= 0) await this.api.mkdir({ ...c, path: path.slice(0, slash) })
    const sha256 = bytesHash(buffer)
    try { await this.api.write({ ...c, path, buffer, expectedHash: null }) }
    catch (error) {
      const current = await this.api.read({ ...c, path }).catch(() => { throw error })
      if (current.sha256 !== sha256 || !current.buffer.equals(buffer)) throw error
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
