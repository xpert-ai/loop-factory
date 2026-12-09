import { Injectable } from '@nestjs/common'
import { z } from 'zod/v3'
import { ViewExtensionProvider, type IXpertViewExtensionProvider, type ProjectPipelineContext,
  type XpertViewFileResource } from '@xpert-ai/plugin-sdk'
import type { ConversationResourceCard, XpertExtensionViewManifest, XpertResolvedViewHostContext,
  XpertViewFileAccessRequest, XpertViewQuery } from '@xpert-ai/contracts'
import { FileDeliveryStore } from './store'
import { FileDeliveryError, FILE_FEATURE } from './contracts'
import { label, NAMESPACE } from '../constants'

export const DELIVERY_PROVIDER = 'loopfactory.delivery'
export const DELIVERY_VIEW = 'files'
export const DELIVERY_VIEW_KEY = `${DELIVERY_PROVIDER}__${DELIVERY_VIEW}`
const targetSchema = z.tuple([z.string().uuid(), z.coerce.number().int().min(0).max(231)])

export async function deliveryCards(store: FileDeliveryStore, c: ProjectPipelineContext,
  operationId: string): Promise<ConversationResourceCard[]> {
  const { receipt } = await store.delivery(c, operationId)
  for (const file of receipt.files) await store.files.verified(c, file)
  return [{ resource: { namespace: NAMESPACE, type: 'package-delivery', id: operationId },
    title: label('Delivery files', '交付文件').en_US,
    open: { target: 'workbench.view', viewKey: DELIVERY_VIEW_KEY, selectionId: operationId },
    description: receipt.summary.slice(0, 1600),
    content: Array.from({ length: Math.ceil(receipt.files.length / 100) }, (_, page) => ({
      kind: 'file-list' as const, files: receipt.files.slice(page * 100, (page + 1) * 100).map((file, offset) => ({
        id: String(page * 100 + offset), title: file.path.split('/').slice(-1)[0],
        description: `${file.kind} · ${file.bytes} bytes`,
        file: { viewKey: DELIVERY_VIEW_KEY, fileKey: 'delivery-file', targetId: `${operationId}:${page * 100 + offset}` }
      }))
    })) }]
}

@Injectable() @ViewExtensionProvider(DELIVERY_PROVIDER)
export class FileDeliveryView implements IXpertViewExtensionProvider {
  constructor(private readonly store: FileDeliveryStore) {}
  supports(c: XpertResolvedViewHostContext) { return c.hostType === 'agent' && Boolean(c.runtimeScope?.projectId) }
  getViewManifests(c: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!this.supports(c) || slot !== 'agent.workbench.main') return []
    return [{ key: DELIVERY_VIEW, title: label('Delivery files', '交付文件'), hostType: 'agent', slot,
      source: { provider: DELIVERY_PROVIDER, plugin: '@xpert-ai/plugin-loopfactory' },
      activation: { requiredFeatures: [FILE_FEATURE] }, fileAccess: { purposes: ['download', 'preview'] },
      view: { type: 'table', columns: [{ key: 'path', label: label('File', '文件') },
        { key: 'kind', label: label('Kind', '类型') }, { key: 'bytes', label: label('Bytes', '大小') }] },
      dataSource: { mode: 'platform', querySchema: { supportsSelection: true }, cache: { enabled: false } } }]
  }
  private context(c: XpertResolvedViewHostContext, key: string): ProjectPipelineContext {
    if (!this.supports(c) || key !== DELIVERY_VIEW) throw new FileDeliveryError('file_delivery_unavailable')
    return { projectId: z.string().uuid().parse(c.runtimeScope?.projectId),
      actor: { tenantId: c.tenantId, organizationId: c.organizationId ?? null, userId: c.userId } }
  }
  async getViewData(c: XpertResolvedViewHostContext, key: string, query: XpertViewQuery) {
    const { receipt } = await this.store.delivery(this.context(c, key), z.string().uuid().parse(query.selectionId))
    return { items: receipt.files, meta: { summary: receipt.summary, acceptance: receipt.acceptance } }
  }
  async resolveViewFile(c: XpertResolvedViewHostContext, key: string, input: XpertViewFileAccessRequest): Promise<XpertViewFileResource> {
    const context = this.context(c, key)
    if (input.fileKey !== 'delivery-file') throw new FileDeliveryError('file_delivery_unavailable')
    const [id, index] = targetSchema.parse(input.targetId?.split(':'))
    const { receipt } = await this.store.delivery(context, id)
    const file = receipt.files[index]
    if (!file) throw new FileDeliveryError('file_delivery_unavailable')
    await this.store.files.verified(context, file)
    return { reference: { source: 'platform.workspace.files', ...context.actor,
      catalog: 'projects', scopeId: context.projectId, projectId: context.projectId,
      filePath: file.path, workspacePath: file.path },
      fileName: file.path.split('/').slice(-1)[0], mimeType: 'application/octet-stream', size: file.bytes }
  }
}
