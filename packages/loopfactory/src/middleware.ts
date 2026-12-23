import { Injectable } from '@nestjs/common'
import { tool } from '@langchain/core/tools'
import { SystemMessage } from '@langchain/core/messages'
import { z } from 'zod/v3'
import { defineAgentTool, AgentMiddlewareStrategy, type IAgentMiddlewareStrategy, type IAgentMiddlewareContext, type AgentMiddleware } from '@xpert-ai/plugin-sdk'
import type { TAgentMiddlewareMeta } from '@xpert-ai/contracts'
import { LoopFactoryCatalog, sops } from './catalog.js'
import { brandIcons } from './brand.js'
import { localizedText } from './i18n.js'

export const PROVIDER = 'loopfactory-catalog'
export const FEATURE = 'loopfactory.catalog'
type SopKey = typeof sops[number]['key']
const sopKeySchema = z.enum(sops.map(sop => sop.key) as [SopKey, ...SopKey[]])
export const catalogOptionsSchema = z.object({ fixedSopKey: sopKeySchema.optional() }).strict()
type Options = z.output<typeof catalogOptionsSchema>
@Injectable()
@AgentMiddlewareStrategy(PROVIDER)
export class LoopFactoryMiddleware implements IAgentMiddlewareStrategy<Options> {
  constructor(private readonly catalog: LoopFactoryCatalog) {}
  readonly meta: TAgentMiddlewareMeta = { name: PROVIDER, features: [FEATURE, 'project.tasks'], label: { en_US: 'LoopFactory SOPs', zh_Hans: 'LoopFactory 流程目录' },
    icon: brandIcons.factory,
    description: { en_US: 'Read authorized Projects, scenario-owned SOPs and native runs.', zh_Hans: '读取授权项目、场景流程与平台运行记录。' },
    configSchema: { type: 'object', properties: { fixedSopKey: { type: 'string', enum: [...sopKeySchema.options],
      title: { en_US: 'Fixed SOP', zh_Hans: '固定 SOP' },
      description: { en_US: 'Fix the preflight SOP for a dedicated Assistant. Omit to let a general Assistant select from the SOP catalog.',
        zh_Hans: '为专用助手固定预检 SOP；留空时由通用助手从 SOP 目录中选择。' } } }, additionalProperties: false } }
  getToolNames(options: Options = {}) {
    catalogOptionsSchema.parse(options)
    return ['loopfactory_projects', 'loopfactory_sops', 'loopfactory_runs', 'loopfactory_preflight']
  }
  createMiddleware(options: Options, context: IAgentMiddlewareContext): AgentMiddleware {
    const { fixedSopKey } = catalogOptionsSchema.parse(options === undefined ? {} : options)
    const actor = () => ({ tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId })
    const project = (projectId?: string) => {
      const selected = projectId ?? context.projectId
      if (!selected) throw new Error('project_selection_required: Select an authorized project before checking its SOPs.')
      return { actor: actor(), projectId: selected }
    }
    const projectId = z.string().uuid().optional().describe('Omit for the current conversation Project. Supply only for an explicitly selected different Project.')
    const inspectionSchema = z.object({ projectId, bindingId: z.string().uuid().optional()
      .describe('Omit to discover saved bindings. Supply only an exact ID returned by inspection for an explicit selection.') }).strict()
    const inspectionDescription = 'Read current SOP configuration checks, actual saved binding choices, published role availability and file-handoff account sources. Omit bindingId to discover choices; never invent an ID. This read-only check cannot prove model quota, role runtime authorization or live environment readiness and does not configure, start, accept or publish work.'
    const preflight = fixedSopKey
      ? defineAgentTool(async ({ projectId, bindingId }) => JSON.stringify(await this.catalog.preflight(project(projectId), { sopKey: fixedSopKey, bindingId })), {
        name: 'loopfactory_preflight', schema: inspectionSchema,
        metadata: { toolName: localizedText('tools.preflight') },
        description: `Inspect this Assistant's configured SOP: ${sops.find(sop => sop.key === fixedSopKey)!.title} (${fixedSopKey}). With the current Project and no explicit binding selection, call with {}. ${inspectionDescription}`
      })
      : defineAgentTool(async ({ projectId, sopKey, bindingId }) => JSON.stringify(await this.catalog.preflight(project(projectId), { sopKey, bindingId })), {
        metadata: { toolName: localizedText('tools.preflight') },
        name: 'loopfactory_preflight', schema: inspectionSchema.extend({ sopKey: sopKeySchema
          .describe(`Select the SOP to inspect: ${sops.map(sop => `${sop.key}: ${sop.title}`).join('; ')}. A catalog entry does not establish availability in this Project.`) }),
        description: inspectionDescription
      })
    return { name: PROVIDER, wrapModelCall: (request, handler) => {
      const hint = context.projectId
        ? `Current conversation Project: ${context.projectId}. For requests about the current Project, omit projectId in LoopFactory tools; they use this host-selected context. Do not guess another Project from names or search unrelated Projects. Catalog tools are read-only; their receipts describe configuration checks and unverified execution prerequisites, not whether the Assistant's overall task is complete.`
        : 'No Project is selected in this conversation. Use loopfactory_projects when needed and ask the user to choose a Project; do not guess one from its name.'
      const content = request.systemMessage?.content ?? ''
      return handler({ ...request, systemMessage: new SystemMessage({
        content: typeof content === 'string' ? `${content}\n\n${hint}` : [...content, { type: 'text', text: hint }]
      }) })
    }, tools: [
      tool(async () => JSON.stringify(await this.catalog.projects(actor())), {
        metadata: { toolName: localizedText('tools.projects') },
        name: 'loopfactory_projects', schema: z.object({}).strict(), description: 'List Projects readable by the current actor. Membership is checked by the platform; results do not establish scenario or runtime readiness.'
      }),
      defineAgentTool(async ({ projectId }) => JSON.stringify(await this.catalog.catalog(project(projectId))), {
        metadata: { toolName: localizedText('tools.sops') },
        name: 'loopfactory_sops', schema: z.object({ projectId }).strict(),
        description: 'Read the current Project pipeline catalog and exact Coding SOP template references. This is read-only and never configures or starts a run. not-in-project-catalog can mean a different project type or a missing declaration import; it does not prove an uninstalled native plugin. declarative-template entries are portable SOP file packages: use the platform pipeline catalog to read the complete source and author a custom copy with its own package identity. Availability is not runtime or remote-delivery acceptance. Preserve formal acceptance, approvals and external delivery requirements.'
      }),
      preflight,
      defineAgentTool(async ({ projectId, after }) => JSON.stringify(await this.catalog.runs(project(projectId), after)), {
        metadata: { toolName: localizedText('tools.runs') },
        name: 'loopfactory_runs', schema: z.object({ projectId, after: z.string().optional() }).strict(),
        description: 'Read a bounded page of native Pipeline run summaries for one authorized Project. Follow the returned pagination cursor. These are host-owned observations; do not infer completion from a template or create a second scheduler.'
      })
    ] }
  }
}
