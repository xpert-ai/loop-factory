import { Inject, Injectable, Logger, ForbiddenException, BadRequestException } from '@nestjs/common'
import { z } from 'zod/v3'
import type { ProjectPipelineAnalytics } from '@xpert-ai/contracts'
import { ProjectPipelineAnalyticsRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type ProjectAccessActor, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { LoopFactoryCatalog } from './catalog.js'

export const dashboardQuerySchema = z.object({
  projectId: z.string().uuid().optional(), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
  page: z.number().int().min(1).max(10000).default(1),
  filter: z.enum(['all', 'needsYou', 'running', 'failed', 'blocked', 'unknown', 'completed', 'cancelled']).default('all'),
  tab: z.enum(['overview', 'sops']).default('overview'),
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
  analytics: Section<DashboardSnapshot> | null
  catalog: Section<Awaited<ReturnType<LoopFactoryCatalog['catalog']>>> | null
  preflight?: Section<Awaited<ReturnType<LoopFactoryCatalog['preflight']>>> | null
  runs: { items: ProjectPipelineAnalytics['byInstance']; total: number; page: number; pageSize: number } | null
}

@Injectable()
export class LoopFactoryDashboard {
  private readonly logger = new Logger('LoopFactoryDashboard')
  constructor(private readonly catalog: LoopFactoryCatalog,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}

  async read(actor: ProjectAccessActor, input: DashboardQuery, now = new Date()): Promise<DashboardData> {
    const parsed = dashboardQuerySchema.safeParse(input)
    if (!parsed.success) throw new BadRequestException('invalid_dashboard_query')
    const query = parsed.data
    // Only expose names/selection handles, never role bindings, actors or Assistant identities.
    const projects = (await this.catalog.projects(actor)).map(project => ({
      projectId: project.projectId, name: project.name || project.projectId, archived: project.archived
    }))
    if (query.projectId && !projects.some(project => project.projectId === query.projectId)) {
      throw new ForbiddenException('project_not_readable')
    }
    const result: DashboardData = { projects, selectedProjectId: query.projectId ?? null, days: query.days, analytics: null, catalog: null, runs: null }
    if (!query.projectId) return result
    const context = { actor, projectId: query.projectId }
    const window = { from: new Date(now.getTime() - query.days * 86400_000).toISOString(), to: now.toISOString() }
    const readSection = async <T>(name: string, read: () => Promise<T>): Promise<Section<T>> => {
      try { return { status: 'ready', value: await read() } }
      catch (error) {
        this.logger.warn(`${name} unavailable (${error instanceof Error ? error.name : 'unknown'})`)
        return { status: 'unavailable', code: `${name}_unavailable` }
      }
    }
    const [analytics, catalog, preflight] = await Promise.all([
      readSection('analytics', async () => this.capabilities.require(ProjectPipelineAnalyticsRuntimeCapability).read(context, window)),
      readSection('catalog', async () => this.catalog.catalog(context)),
      query.preflightSop ? readSection('preflight', () => this.catalog.preflight(context, {
        sopKey: query.preflightSop!, bindingId: query.bindingId
      })) : null
    ])
    if (analytics.status !== 'ready') return { ...result, analytics, catalog, preflight }
    const { byInstance, byExecutor: _executors, ...snapshot } = analytics.value
    const rows = byInstance.filter(item => query.filter === 'all' || (query.filter === 'needsYou'
      ? item.current.needsYou > 0 : item.current.work[query.filter] > 0))
    const pageSize = 20, page = Math.min(query.page, Math.max(1, Math.ceil(rows.length / pageSize)))
    return { ...result, analytics: { status: 'ready', value: snapshot }, catalog, preflight,
      runs: { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize } }
  }
}
