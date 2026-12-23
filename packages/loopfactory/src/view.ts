import { Injectable, BadRequestException } from '@nestjs/common'
import { readFile } from 'node:fs/promises'
import { z } from 'zod/v3'
import { ViewExtensionProvider, renderRemoteReactIframeHtml, type IXpertViewExtensionProvider, type XpertViewProviderRuntime } from '@xpert-ai/plugin-sdk'
import { WORKBENCH_NAVIGATION_OPEN_COMMAND, type XpertResolvedViewHostContext,
  type XpertExtensionViewManifest, type XpertRemoteComponentViewSchema, type XpertViewQuery } from '@xpert-ai/contracts'
import { LoopFactoryDashboard, dashboardQuerySchema } from './dashboard.js'
import { FEATURE, PROVIDER } from './middleware.js'

export const DASHBOARD_VIEW = 'operations_dashboard'
const title = { en_US: 'Project overview', zh_Hans: '项目运行看板' }
const actorSchema = z.object({ tenantId: z.string().uuid(), organizationId: z.string().uuid().nullish(), userId: z.string().uuid() })
import { brandIcons } from './brand.js'
const icon = brandIcons.factory

@Injectable()
@ViewExtensionProvider(PROVIDER)
export class LoopFactoryView implements IXpertViewExtensionProvider {
  constructor(private readonly dashboard: LoopFactoryDashboard) {}
  supports(context: XpertResolvedViewHostContext) { return context.hostType === 'agent' }
  getViewManifests(_context: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!['agent.workbench.fixed', 'agent.workbench.main'].includes(slot)) return []
    return [{ key: DASHBOARD_VIEW, title, icon, hostType: 'agent', slot, order: 30,
      activation: { requiredFeatures: [FEATURE] }, source: { provider: PROVIDER, plugin: '@xpert-ai/plugin-loopfactory' }, refreshable: true,
      clientCommands: [{ key: WORKBENCH_NAVIGATION_OPEN_COMMAND }, { key: 'project.create.open' }],
      ...(slot === 'agent.workbench.fixed' ? { workbench: { fixed: true, menu: { enabled: true, label: title, icon, order: 30 } } } : {}),
      view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { isolation: 'iframe', entry: 'dashboard' }, dataSource: { mode: 'platform' } },
      dataSource: { mode: 'platform', querySchema: { supportsParameters: true }, cache: { enabled: false } },
      parameters: [{ key: 'projectId', type: 'string', label: { en_US: 'Project', zh_Hans: '项目' } },
        { key: 'days', type: 'number', label: { en_US: 'Execution window', zh_Hans: '执行时间范围' } },
        { key: 'page', type: 'number', label: { en_US: 'Page', zh_Hans: '页码' } },
        { key: 'filter', type: 'string', label: { en_US: 'Run filter', zh_Hans: '运行筛选' } },
        { key: 'selection', type: 'string', label: { en_US: 'Report projects', zh_Hans: '统计项目' } },
        { key: 'group', type: 'string', label: { en_US: 'Group', zh_Hans: '分组' } },
        { key: 'metric', type: 'string', label: { en_US: 'Metric', zh_Hans: '指标' } },
        { key: 'verifyZip', type: 'boolean', label: { en_US: 'Verify archives', zh_Hans: '校验 ZIP' } },
        { key: 'previous', type: 'boolean', label: { en_US: 'Previous period', zh_Hans: '上期' } },
        { key: 'instanceId', type: 'string', label: { en_US: 'Pipeline', zh_Hans: '流水线' } },
        { key: 'version', type: 'string', label: { en_US: 'Template version', zh_Hans: '模板版本' } },
        { key: 'section', type: 'string', label: { en_US: 'Data section', zh_Hans: '数据分区' } },
        { key: 'tab', type: 'string', label: { en_US: 'Section', zh_Hans: '页签' } },
        { key: 'preflightSop', type: 'string', label: { en_US: 'SOP setup', zh_Hans: '流程配置检查' } },
        { key: 'bindingId', type: 'string', label: { en_US: 'Pipeline binding', zh_Hans: '流水线绑定' } }] }]
  }
  async getRemoteComponentEntry(context: XpertResolvedViewHostContext, key: string, component: XpertRemoteComponentViewSchema['component']) {
    if (!this.supports(context) || key !== DASHBOARD_VIEW || component.entry !== 'dashboard') throw new Error('view_not_found')
    const [appScript, appCss] = await Promise.all(['app.js', 'app.css'].map(file => readFile(new URL(`./remote-components/dashboard/${file}`, import.meta.url), 'utf8')))
    return { html: renderRemoteReactIframeHtml({ title: 'LoopFactory', reactUmd: '', reactDomUmd: '', appScript, appCss }), contentType: 'text/html; charset=utf-8' as const }
  }
  async getViewData(context: XpertResolvedViewHostContext, key: string, query: XpertViewQuery, runtime?: XpertViewProviderRuntime) {
    if (!this.supports(context) || key !== DASHBOARD_VIEW) throw new Error('view_not_found')
    const actor = actorSchema.parse(context)
    const parsed = dashboardQuerySchema.safeParse(query.parameters ?? {})
    if (!parsed.success) throw new BadRequestException('invalid_dashboard_query')
    if (!runtime) throw new Error('loopfactory_scoped_runtime_required')
    const parameters = parsed.data
    const meta = await this.dashboard.read(actor, { ...parameters, projectId: parameters.projectId ?? (['portfolio', 'delivery', 'runs'].includes(parameters.section ?? '') ? undefined : context.runtimeScope?.projectId ?? undefined) }, runtime.capabilities)
    return { items: [], meta }
  }
}
