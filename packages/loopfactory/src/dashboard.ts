import { Injectable, Logger, ForbiddenException, BadRequestException } from '@nestjs/common'
import { z } from 'zod/v3'
import type { ProjectPipelineAnalytics } from '@xpert-ai/contracts'
import { ProjectPipelineAnalyticsRuntimeCapability,
  type ProjectAccessActor, type RuntimeCapabilityReader } from '@xpert-ai/plugin-sdk'
import { belongsToApplication } from './application.js'
import { LoopFactoryCatalog } from './catalog.js'

export const dashboardQuerySchema = z.object({
  projectId: z.string().uuid().optional(), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
  page: z.number().int().min(1).max(10000).default(1),
  filter: z.enum(['all', 'needsYou', 'running', 'failed', 'blocked', 'unknown', 'completed', 'cancelled']).default('all'),
  tab: z.enum(['overview', 'sops']).default('overview'),
  // Requests without a section keep the combined response for older Views.
  section: z.enum(['overview', 'catalog', 'preflight']).optional(),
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
