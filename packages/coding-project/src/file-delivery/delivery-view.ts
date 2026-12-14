import { readFile } from 'node:fs/promises'
import { join, posix } from 'node:path'
import { Injectable, NotFoundException } from '@nestjs/common'
import { z } from 'zod/v3'
import { renderRemoteReactIframeHtml, ViewExtensionProvider, type IXpertViewExtensionProvider, type ProjectPipelineContext,
  type XpertViewFileResource } from '@xpert-ai/plugin-sdk'
import { AGENT_WORKBENCH_SLOT, type ConversationResourceCard, type XpertExtensionViewManifest, type XpertResolvedViewHostContext,
  type XpertRemoteComponentViewSchema, type XpertViewFileAccessRequest, type XpertViewQuery } from '@xpert-ai/contracts'
import { FileDeliveryStore } from './store'
import { FileDeliveryError, FILE_FEATURE } from './contracts'
import { label, NAMESPACE } from '../constants'
import { codingError, conflict } from '../errors'

export const DELIVERY_PROVIDER = 'loopfactory.delivery'
export const DELIVERY_VIEW = 'files'
export const DELIVERY_VIEW_KEY = `${DELIVERY_PROVIDER}__${DELIVERY_VIEW}`
const targetSchema = z.tuple([z.string().uuid(), z.string().regex(/^(0|[1-9]\d{0,2})$/).transform(Number)])

const unavailable = () => new NotFoundException(codingError('CODING_DELIVERY_NOT_FOUND'))

// Only translate sealed file failures at the View boundary. Pipeline consumers need the original codes.
function viewReadError(error: unknown): never {
  if (error instanceof FileDeliveryError) {
    switch (error.code) {
      case 'sealed_file_missing':
      case 'file_delivery_unavailable':
        throw unavailable()
      case 'sealed_file_changed':
      case 'file_too_large':
      case 'file_hash_mismatch':
        throw conflict('CODING_EVIDENCE_IDENTITY_MISMATCH')
    }
  }
  throw error
}

const pageSize = 20
const entry = 'delivery-files'
const title = { ...label('Delivery files', '交付文件'), zh_Hant: '交付檔案' }
function viewTitle(locale?: string) {
  if (!locale?.startsWith('zh')) return title.en_US
  return /[-_](Hant|TW|HK|MO)\b/i.test(locale) ? title.zh_Hant : title.zh_Hans
}
const basename = posix.basename
const fileTarget = (operationId: string, index: number) => `${operationId}:${index}`

export async function deliveryCards(store: FileDeliveryStore, c: ProjectPipelineContext,
  operationId: string): Promise<ConversationResourceCard[]> {
  const { receipt, directory } = await store.delivery(c, operationId)
  const names = new Map<string, number>()
  for (const file of receipt.files) {
    await store.files.verified(c, file)
    const name = basename(file.path)
    names.set(name, (names.get(name) ?? 0) + 1)
  }
  return [{ resource: { namespace: NAMESPACE, type: 'package-delivery', id: operationId },
    title: title.en_US,
    open: { target: 'workbench.view', viewKey: DELIVERY_VIEW_KEY, selectionId: operationId },
    description: receipt.summary.slice(0, 1600),
    content: Array.from({ length: Math.ceil(receipt.files.length / 100) }, (_, page) => ({
      kind: 'file-list' as const, files: receipt.files.slice(page * 100, (page + 1) * 100).map((file, offset) => ({
        id: String(page * 100 + offset),
        title: names.get(basename(file.path)) === 1 ? basename(file.path) : file.path.slice(directory.length),
        description: `${file.kind} · ${file.bytes} bytes`,
        file: { viewKey: DELIVERY_VIEW_KEY, fileKey: 'delivery-file', targetId: fileTarget(operationId, page * 100 + offset) }
      }))
    })) }]
}

@Injectable() @ViewExtensionProvider(DELIVERY_PROVIDER)
export class FileDeliveryView implements IXpertViewExtensionProvider {
  constructor(private readonly store: FileDeliveryStore) {}
  supports(c: XpertResolvedViewHostContext) { return c.hostType === 'agent' && Boolean(c.runtimeScope?.projectId) }
  getViewManifests(c: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!this.supports(c) || slot !== AGENT_WORKBENCH_SLOT) return []
    return [{ key: DELIVERY_VIEW, title, hostType: 'agent', slot,
      source: { provider: DELIVERY_PROVIDER, plugin: '@xpert-ai/plugin-loopfactory' },
      activation: { requiredFeatures: [FILE_FEATURE] }, fileAccess: { purposes: ['download', 'preview'] },
      workbench: { openMode: 'on-demand', menu: { enabled: false } },
      view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { entry, isolation: 'iframe' },
        dataSource: { mode: 'platform' } },
      dataSource: { mode: 'platform', querySchema: { supportsSelection: true, supportsPagination: true, defaultPageSize: pageSize },
        cache: { enabled: false } } }]
  }
  async getRemoteComponentEntry(c: XpertResolvedViewHostContext, key: string, component: XpertRemoteComponentViewSchema['component']) {
    if (!this.supports(c) || key !== DELIVERY_VIEW || component.entry !== entry) throw unavailable()
    const [appScript, appCss] = await Promise.all(['app.js', 'app.css'].map(file =>
      readFile(join(__dirname, '../../remote-components', entry, file), 'utf8')))
    return { html: renderRemoteReactIframeHtml({ title: viewTitle(c.locale),
      reactUmd: '', reactDomUmd: '', appScript, appCss }), contentType: 'text/html; charset=utf-8' as const }
  }
  private context(c: XpertResolvedViewHostContext, key: string): ProjectPipelineContext {
    if (!this.supports(c) || key !== DELIVERY_VIEW) throw unavailable()
    return { projectId: z.string().uuid().parse(c.runtimeScope?.projectId),
      actor: { tenantId: c.tenantId, organizationId: c.organizationId ?? null, userId: c.userId } }
  }
  async getViewData(c: XpertResolvedViewHostContext, key: string, query: XpertViewQuery) {
    const id = z.string().uuid().safeParse(query.selectionId)
    if (!id.success) throw unavailable()
    const { receipt, directory } = await this.store.delivery(this.context(c, key), id.data).catch(viewReadError)
    const page = z.number().int().positive().default(1).parse(query.page)
    const start = (page - 1) * pageSize
    const items = receipt.files.slice(start, start + pageSize).map((file, offset) => ({
      ...file, path: file.path.slice(directory.length), targetId: fileTarget(receipt.operationId, start + offset)
    }))
    return { items, total: receipt.files.length, page, pageSize,
      meta: { operationId: receipt.operationId, summary: receipt.summary, acceptance: receipt.acceptance } }
  }
  async resolveViewFile(c: XpertResolvedViewHostContext, key: string, input: XpertViewFileAccessRequest): Promise<XpertViewFileResource> {
    const context = this.context(c, key)
    if (input.fileKey !== 'delivery-file') throw unavailable()
    const target = targetSchema.safeParse(input.targetId?.split(':'))
    if (!target.success) throw unavailable()
    const [id, index] = target.data
    const { receipt } = await this.store.delivery(context, id).catch(viewReadError)
    const file = receipt.files[index]
    if (!file) throw unavailable()
    await this.store.files.verified(context, file).catch(viewReadError)
    return { reference: { source: 'platform.workspace.files', ...context.actor,
      catalog: 'projects', scopeId: context.projectId, projectId: context.projectId,
      filePath: file.path, workspacePath: file.path },
      fileName: basename(file.path), mimeType: 'application/octet-stream', size: file.bytes }
  }
}
