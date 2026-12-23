import { LocalPackageReport } from '@loopfactory/coding-project'
import { summarize, runPage, packageFunnel } from './portfolio.js'
import { Injectable, Logger, ForbiddenException, BadRequestException } from '@nestjs/common'
import { z } from 'zod/v3'
import type { ProjectPipelineAnalytics } from '@xpert-ai/contracts'
import { ProjectPipelineAnalyticsRuntimeCapability, ProjectPipelinePortfolioRuntimeCapability, ProjectPipelinesRuntimeCapability,
  type ProjectAccessActor, type RuntimeCapabilityReader } from '@xpert-ai/plugin-sdk'
import { belongsToApplication } from './application.js'
import { LoopFactoryCatalog } from './catalog.js'

export const dashboardQuerySchema = z.object({
  projectId: z.string().uuid().optional(), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
  page: z.number().int().min(1).max(10000).default(1),
  filter: z.enum(['all', 'needsYou', 'running', 'failed', 'blocked', 'unknown', 'completed', 'cancelled']).default('all'),
  selection: z.string().max(1849).optional(),
  group: z.string().min(1).max(300).optional(),
  metric: z.enum(['all', 'active', 'blocked', 'human']).default('all'),
  previous: z.boolean().default(false), verifyZip: z.boolean().default(false),
  instanceId: z.string().uuid().optional(),
  version: z.string().min(1).max(80).optional(),
  tab: z.enum(['overview', 'sops', 'portfolio']).default('overview'),
  // Requests without a section keep the combined response for older Views.
  section: z.enum(['overview', 'catalog', 'preflight', 'portfolio', 'delivery', 'diagnosis', 'runs']).optional(),
  preflightSop: z.string().min(1).max(120).optional(),
  bindingId: z.string().uuid().optional()
}).strict()
export type DashboardQuery = z.input<typeof dashboardQuerySchema>
export type DashboardSnapshot = Omit<ProjectPipelineAnalytics, 'byInstance' | 'byExecutor'>
type Section<T> = { status: 'ready'; value: T } | { status: 'unavailable'; code: string }
export type DashboardData = {
  projects: { projectId: string; name: string; archived: boolean }[]
  selectedProjectId: string | null
  days: 7 | 30 | 90
  portfolio?: ReturnType<typeof summarize>
  page?: ReturnType<typeof runPage>
  delivery?: Section<ReturnType<typeof packageFunnel>>
  diagnosis?: Section<{ title: string; failed: boolean; work: boolean }[]>
  analytics: Section<DashboardSnapshot> | null
  catalog: Section<Awaited<ReturnType<LoopFactoryCatalog['catalog']>>> | null
  preflight?: Section<Awaited<ReturnType<LoopFactoryCatalog['preflight']>>> | null
  runs: { items: ProjectPipelineAnalytics['byInstance']; total: number; page: number; pageSize: number } | null
}

@Injectable()
export class LoopFactoryDashboard {
  constructor(private readonly packages?: LocalPackageReport) {}
  private readonly logger = new Logger('LoopFactoryDashboard')
  async read(actor: ProjectAccessActor, input: DashboardQuery, capabilities: RuntimeCapabilityReader, now = new Date()): Promise<DashboardData> {
    const client = new LoopFactoryCatalog(capabilities)
    const parsed = dashboardQuerySchema.safeParse(input)
    if (!parsed.success || (parsed.data.section === 'preflight' && !parsed.data.preflightSop)) throw new BadRequestException('invalid_dashboard_query')
    const query = parsed.data
    // Only expose names/selection handles, never role bindings, actors or Assistant identities.
    const projects = (await client.projects(actor)).filter(belongsToApplication).map(project => ({
      projectId: project.projectId, name: project.name || project.projectId, archived: project.archived
    }))
    if (query.projectId && !projects.some(project => project.projectId === query.projectId)) {
      throw new ForbiddenException('project_not_readable')
    }
    const result: DashboardData = { projects, selectedProjectId: query.projectId ?? null, days: query.days, analytics: null, catalog: null, runs: null }
    const size = query.days * 86400_000
    const to = now.getTime() - (query.previous ? size : 0)
    const window = { from: new Date(to - size).toISOString(), to: new Date(to).toISOString() }
    const readSection = async <T>(name: string, read: () => Promise<T>): Promise<Section<T>> => {
      try { return { status: 'ready', value: await read() } }
      catch (error) {
        if (error && typeof error === 'object' && 'status' in error && [401, 403].includes(Number(error.status))) throw error
        this.logger.warn(`${name} unavailable (${error instanceof Error ? error.name : 'unknown'})`)
        return { status: 'unavailable', code: `${name}_unavailable` }
      }
    }
    if (query.section === 'portfolio' || query.section === 'delivery' || query.section === 'runs') {
      if (!query.selection && query.section === 'portfolio') return result
      const ids = z.array(z.string().uuid()).min(1).max(50).safeParse(query.selection?.split(','))
      if (!ids.success || new Set(ids.data).size !== ids.data.length) throw new BadRequestException('invalid_selection')
      if (!ids.data.every(id => projects.some(p => p.projectId === id && !p.archived))) throw new ForbiddenException('project_not_readable')
      const report = await capabilities.require(ProjectPipelinePortfolioRuntimeCapability).read(actor, { projectIds: ids.data, window })
      if (query.section === 'delivery') {
        const version = query.version
        if (!version || !this.packages) throw new BadRequestException('invalid_package_report')
        const packages = this.packages
        result.delivery = await readSection('delivery', async () =>
          packageFunnel(report, await packages.read(actor, report.byProject, window, version, query.verifyZip)))
      } else {
        if (query.section === 'portfolio') result.portfolio = summarize(report)
        result.page = runPage(report, query.metric, query.group, query.page)
      }
      return result
    }
    if (!query.projectId) return result
    const context = { actor, projectId: query.projectId }
    if (query.section === 'diagnosis') {
      const instanceId = query.instanceId
      if (!instanceId) throw new BadRequestException('missing_pipeline')
      result.diagnosis = await readSection('diagnosis', async () => {
        const graph = await capabilities.require(ProjectPipelinesRuntimeCapability).graph(context, instanceId)
        return graph.nodes.flatMap(({ projection: { state, title, kind } }) =>
          ['work', 'human_gate', 'external_wait'].includes(kind) && state.applicability === 'selected' &&
          state.freshness === 'current' && ['pending', 'active', 'failed'].includes(state.lifecycle) && state.readiness === 'blocked'
            ? [{ title, failed: state.lifecycle === 'failed', work: kind === 'work' }] : [])
      })
      return result
    }
    const [analytics, catalog, preflight] = await Promise.all([
      !query.section || query.section === 'overview' ? readSection('analytics', async () => capabilities.require(ProjectPipelineAnalyticsRuntimeCapability).read(context, window)) : null,
      !query.section || query.section === 'catalog' ? readSection('catalog', () => client.catalog(context)) : null,
      (!query.section || query.section === 'preflight') && query.preflightSop ? readSection('preflight', () => client.preflight(context, {
        sopKey: query.preflightSop!, bindingId: query.bindingId
      })) : null
    ])
    if (analytics?.status !== 'ready') return { ...result, analytics, catalog, preflight }
    const { byInstance, byExecutor: _executors, ...snapshot } = analytics.value
    const rows = byInstance.filter(item => query.filter === 'all' || (query.filter === 'needsYou'
      ? item.current.needsYou > 0 : item.current.work[query.filter] > 0))
    const pageSize = 20, page = Math.min(query.page, Math.max(1, Math.ceil(rows.length / pageSize)))
    return { ...result, analytics: { status: 'ready', value: snapshot }, catalog, preflight,
      runs: { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize } }
  }
}
