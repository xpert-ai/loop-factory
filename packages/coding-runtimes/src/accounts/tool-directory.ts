import { z } from 'zod/v3'
import { CliModelProfilesCapability, type XpertViewProviderRuntime } from '@xpert-ai/plugin-sdk'
import type { CodingToolCatalogItem } from '@xpert-ai/contracts'
import type { CodingIntegrations } from '../extensions/catalog.js'
import { ACCOUNT_PROVIDER, ACCOUNT_VIEW_KEY } from '../extensions/local-contributions.js'
import type { CodingActor } from '../contracts.js'

export const toolIdSchema = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/)
const entry: z.ZodType<CodingToolCatalogItem> = z.object({
  id: toolIdSchema, version: z.string().regex(/^\d+\.\d+\.\d+$/),
  displayName: z.string().min(1).max(150),
  iconDataUrl: z.string().max(43730).regex(/^data:image\/(?:svg\+xml|png);base64,[a-zA-Z0-9+/]+={0,2}$/).optional(),
  profileKnown: z.boolean(), nativeLoginSupported: z.boolean(), backgroundSupported: z.boolean()
}).strict()

export async function accountDirectory(runtime?: XpertViewProviderRuntime) {
  const profiles = runtime?.capabilities.require(CliModelProfilesCapability)
  if (!profiles?.listCatalog) throw new Error('coding_catalog_unavailable')
  const tools = z.array(entry).parse(await profiles.listCatalog())
  if (new Set(tools.map(t => t.id)).size !== tools.length) throw new Error('coding_catalog_invalid')
  return tools
}

type Source = Awaited<ReturnType<CodingIntegrations['sources']>>[number]
type Selection = { toolId?: string; selectionId?: string; page: number }

export function resolveAccountDirectory(integrations: CodingIntegrations, actor: CodingActor,
  directory: readonly CodingToolCatalogItem[], sources: Source[], query: Selection) {
  const tools = directory.map(tool => ({ ...tool, sourceIds: [] as string[] }))
  const byId = new Map(tools.map(tool => [tool.id, tool]))
  const visible: Source[] = []
  const adapters = integrations.localAccounts(actor)
  const owners = new Map<string, string>()
  for (const source of sources) {
    const { id, agent, sourceId } = source.descriptor
    const adapter = adapters.get(id)
    const management = source.status.management
    if (adapter) {
      const tool = byId.get(adapter.agent)
      if (!tool?.profileKnown || sourceId !== ACCOUNT_PROVIDER || agent !== adapter.agent) continue
      tool.sourceIds.push(id)
      owners.set(id, tool.id)
    } else if (management?.provider === ACCOUNT_PROVIDER || management?.viewKey === ACCOUNT_VIEW_KEY || sourceId === ACCOUNT_PROVIDER) {
      // Do not let shadow contributions redirect to the local credential manager.
      continue
    }
    visible.push(source)
  }
  const { toolId, selectionId } = query
  const requested = selectionId ? visible.find(s => s.descriptor.id === selectionId) : undefined
  const missingSelection = !!((selectionId && !requested) || (toolId && !byId.has(toolId)) ||
    (toolId && selectionId && owners.get(selectionId) !== toolId))
  const activeToolId = missingSelection ? undefined : toolId ?? (selectionId ? owners.get(selectionId) :
    (tools.find(tool => tool.sourceIds.length > 0) ?? tools[0])?.id)
  const activeSource = requested?.descriptor.id ?? (activeToolId && byId.get(activeToolId)?.sourceIds[0])
  const selected = missingSelection ? undefined : visible.find(s => s.descriptor.id === activeSource)
  const management = selected?.status.management
  const adapter = selected && activeToolId && management?.provider === ACCOUNT_PROVIDER && management.viewKey === ACCOUNT_VIEW_KEY
    ? adapters.get(selected.descriptor.id) : null
  const pageSize = 20
  const extensions = visible.filter(s => !owners.has(s.descriptor.id))
  const total = tools.length + extensions.length
  // A saved page may outlive the policy or extension list it came from.
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / pageSize)))
  const start = (page - 1) * pageSize
  const pageTools = tools.slice(start, start + pageSize)
  const pageIds = new Set([...pageTools.flatMap(t => t.sourceIds), ...extensions
    .slice(Math.max(0, start - tools.length), Math.max(0, start + pageSize - tools.length)).map(s => s.descriptor.id)])
  return { tools: pageTools, selectedTool: activeToolId ? byId.get(activeToolId) : undefined,
    items: visible.filter(s => pageIds.has(s.descriptor.id)), page, total, pageSize,
    selected, adapter, missingSelection }
}
