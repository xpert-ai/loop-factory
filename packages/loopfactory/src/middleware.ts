import { Injectable } from '@nestjs/common'
import { tool } from '@langchain/core/tools'
import { z } from 'zod/v3'
import { AgentMiddlewareStrategy, type IAgentMiddlewareStrategy, type IAgentMiddlewareContext, type AgentMiddleware } from '@xpert-ai/plugin-sdk'
import type { TAgentMiddlewareMeta } from '@xpert-ai/contracts'
import { LoopFactoryCatalog } from './catalog.js'
import { brandIcons } from './brand.js'

export const PROVIDER = 'loopfactory-catalog'
export const FEATURE = 'loopfactory.catalog'
@Injectable()
@AgentMiddlewareStrategy(PROVIDER)
export class LoopFactoryMiddleware implements IAgentMiddlewareStrategy<Record<string, never>> {
  constructor(private readonly catalog: LoopFactoryCatalog) {}
  readonly meta: TAgentMiddlewareMeta = { name: PROVIDER, features: [FEATURE, 'project.tasks'], label: { en_US: 'LoopFactory SOPs', zh_Hans: 'LoopFactory 流程目录' },
    icon: brandIcons.factory,
    description: { en_US: 'Read authorized Projects, scenario-owned SOPs and native runs.', zh_Hans: '读取授权项目、场景流程与平台运行记录。' },
    configSchema: { type: 'object', properties: {}, additionalProperties: false } }
  getToolNames() { return ['loopfactory_projects', 'loopfactory_sops', 'loopfactory_runs'] }
  createMiddleware(_options: Record<string, never>, context: IAgentMiddlewareContext): AgentMiddleware {
    const actor = () => ({ tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId })
    return { name: PROVIDER, tools: [
      tool(async () => JSON.stringify(await this.catalog.projects(actor())), {
        name: 'loopfactory_projects', schema: z.object({}).strict(), description: 'List Projects readable by the current actor. Membership is checked by the platform; results do not establish scenario or runtime readiness.'
      }),
      tool(async ({ projectId }) => JSON.stringify(await this.catalog.catalog({ actor: actor(), projectId })), {
        name: 'loopfactory_sops', schema: z.object({ projectId: z.string().uuid() }).strict(),
        description: 'Read the current Project native pipeline catalog and exact Coding scenario template references. This is read-only and never configures or starts a run. not-in-project-catalog can mean a different project type or missing contribution; it does not prove an uninstalled plugin. pending-acceptance entries cannot be started. Preserve formal acceptance, approvals and external delivery requirements.'
      }),
      tool(async ({ projectId, after }) => JSON.stringify(await this.catalog.runs({ actor: actor(), projectId }, after)), {
        name: 'loopfactory_runs', schema: z.object({ projectId: z.string().uuid(), after: z.string().optional() }).strict(),
        description: 'Read a bounded page of native Pipeline run summaries for one authorized Project. Follow the returned pagination cursor. These are host-owned observations; do not infer completion from a template or create a second scheduler.'
      })
    ] }
  }
}
