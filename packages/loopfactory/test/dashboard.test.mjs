import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineAnalyticsRuntimeCapability, ProjectPipelineCatalogRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { LoopFactoryDashboard } from '../dist/dashboard.js'
import { LoopFactoryCatalog } from '../dist/catalog.js'
import { LoopFactoryView, DASHBOARD_VIEW } from '../dist/view.js'
import { LoopFactoryMiddleware, FEATURE } from '../dist/middleware.js'
import { pipelineTarget } from '../dist/navigation.js'

const projectId = randomUUID(), otherProjectId = randomUUID()
const actor = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }
const counts = { total: 100, completed: 90, running: 3, blocked: 2, failed: 4, cancelled: 0, unknown: 1 }
const current = { work: counts, business: counts, needsYou: 2 }
const attempts = { total: 0, queued: 0, running: 0, waiting: 0, succeeded: 0, failed: 0, cancelled: 0, unknown: 0, terminal: 0, successRate: null, retries: 0 }
const executions = { attempts, timing: { samples: 0, unavailable: 0, totalMs: null, meanMs: null, medianMs: null, p95Ms: null } }
const byInstance = Array.from({ length: 23 }, (_, i) => ({ id: randomUUID(), title: `Run ${i}`, templateKey: 'fixture', templateVersion: '1', authority: 'platform', runState: 'active', current: { ...current, needsYou: i === 22 ? 1 : 0 }, executions }))
function harness() {
  const registry = new DefaultRuntimeCapabilityRegistry()
  let readable = true
  const analyticsCalls = [], catalogCalls = []
  registry.register(ProjectAccessRuntimeCapability, { async listReadable(input) {
    assert.deepEqual(input.actor, actor)
    return readable ? [{ projectId, name: 'Review', applicationKey: '@xpert-ai/plugin-loopfactory:loopfactory', projectTypeKey: 'coding', archived: false, assistantIds: ['do-not-expose'], role: 'owner' }] : []
  } })
  registry.register(ProjectPipelineCatalogRuntimeCapability, { async list(context) { catalogCalls.push(context); return { items: [], canManage: false } } })
  registry.register(ProjectPipelineAnalyticsRuntimeCapability, { async read(context, window) {
    analyticsCalls.push({ context, window })
    return { projectId, snapshotAt: window.to, businessScope: 'current_rounds', executionScope: 'recorded_history_started_in_window', window,
      current, executions, byInstance, byExecutor: [], coverage: { instances: 23, instancesWithoutCurrentRound: 1, recordedAttempts: 10, attemptsWithoutStartTime: 2, attemptsOutsideWindow: 8, sharedAcrossInstances: 0 } }
  } })
  const catalog = new LoopFactoryCatalog(registry)
  return { registry, catalog, service: new LoopFactoryDashboard(), analyticsCalls, catalogCalls, revoke: () => { readable = false } }
}
test('read-only dashboard reauthorizes each project selection, including revocation', async () => {
  const h = harness()
  assert.equal((await h.service.read(actor, {}, h.registry)).selectedProjectId, null)
  assert.equal(h.analyticsCalls.length, 0)
  await assert.rejects(h.service.read(actor, { projectId: otherProjectId }, h.registry), /project_not_readable/)
  assert.equal(h.analyticsCalls.length, 0)
  await h.service.read(actor, { projectId }, h.registry)
  h.revoke()
  await assert.rejects(h.service.read(actor, { projectId }, h.registry), /project_not_readable/)
  assert.equal(h.analyticsCalls.length, 1)
})
test('server pagination and filters preserve full-snapshot metrics and null denominators', async () => {
  const h = harness(), now = new Date('2026-12-07T08:00:00.000Z')
  const result = await h.service.read(actor, { projectId, page: 2, days: 7 }, h.registry, now)
  assert.deepEqual(h.analyticsCalls[0], { context: { actor, projectId }, window: { from: '2026-11-30T08:00:00.000Z', to: now.toISOString() } })
  assert.equal(result.runs.items.length, 3)
  assert.equal(result.runs.total, 23)
  assert.equal(result.analytics.value.current.work.total, 100)
  assert.equal(result.analytics.value.executions.attempts.successRate, null)
  assert.equal(result.analytics.value.byInstance, undefined)
  assert.equal(result.analytics.value.byExecutor, undefined)
  assert.deepEqual(result.projects, [{ projectId, name: 'Review', archived: false }])
  const filtered = await h.service.read(actor, { projectId, days: 7, filter: 'needsYou', page: 9999 }, h.registry, now)
  assert.deepEqual(filtered.runs.items.map(item => item.id), [byInstance[22].id])
  assert.equal(filtered.runs.page, 1)
  assert.deepEqual(filtered.analytics, result.analytics)
})
test('capability failure is unavailable, not a fabricated zero; independent section survives', async () => {
  const h = harness()
  h.registry.register(ProjectPipelineAnalyticsRuntimeCapability, { async read() { throw new Error('private host details') } })
  const result = await h.service.read(actor, { projectId }, h.registry)
  assert.deepEqual(result.analytics, { status: 'unavailable', code: 'analytics_unavailable' })
  assert.equal(result.runs, null)
  assert.equal(result.catalog.status, 'ready')
  assert(!JSON.stringify(result).includes('private host details'))
  h.registry.register(ProjectAccessRuntimeCapability, { async listReadable() { throw new Error('scope unavailable') } })
  await assert.rejects(h.service.read(actor, { projectId }, h.registry), /scope unavailable/)
})
test('view uses host actor and explicit/current project; rejects identity injection and invalid windows', async () => {
  const h = harness(), view = new LoopFactoryView(h.service)
  const context = { ...actor, hostType: 'agent', hostId: randomUUID(), runtimeScope: { projectId } }
  assert.equal((await view.getViewData(context, DASHBOARD_VIEW, {}, { capabilities: h.registry })).meta.selectedProjectId, projectId)
  await assert.rejects(view.getViewData(context, DASHBOARD_VIEW, { parameters: { userId: randomUUID() } }))
  await assert.rejects(view.getViewData(context, DASHBOARD_VIEW, { parameters: { days: 365 } }))
  await assert.rejects(view.getViewData({ ...context, userId: undefined }, DASHBOARD_VIEW, {}, { capabilities: h.registry }))
  await assert.rejects(view.getViewData({ ...context, hostType: 'project' }, DASHBOARD_VIEW, {}, { capabilities: h.registry }), /view_not_found/)
})
test('dashboard activation follows catalog capability and only exposes navigation', () => {
  const h = harness(), view = new LoopFactoryView(h.service), middleware = new LoopFactoryMiddleware(h.catalog)
  const manifests = view.getViewManifests({}, 'agent.workbench.fixed')
  assert.equal(manifests.length, 1)
  assert.deepEqual(manifests[0].activation.requiredFeatures, [FEATURE])
  assert(middleware.meta.features.includes(FEATURE))
  assert.deepEqual(manifests[0].clientCommands, [{ key: 'workbench.navigation.open' }, { key: 'project.create.open' }])
  assert.equal(manifests[0].actions, undefined)
  assert.deepEqual(middleware.getToolNames(), ['loopfactory_projects', 'loopfactory_sops', 'loopfactory_runs', 'loopfactory_preflight'])
})
test('personal host scope stays personal without inventing an organization', async () => {
  let observed
  const view = new LoopFactoryView({ async read(scope) { observed = scope; return { projects: [], selectedProjectId: null } } })
  await view.getViewData({ ...actor, organizationId: null, hostType: 'agent' }, DASHBOARD_VIEW, {}, { capabilities: harness().registry })
  assert.deepEqual(observed, { ...actor, organizationId: null })
})
test('dashboard navigation requires a run and delegates Assistant selection to the host', () => {
  for (const missing of [undefined, '', ' ']) {
    assert.throws(() => pipelineTarget(projectId, missing), /pipeline_instance_required/)
  }
  const first = randomUUID(), second = randomUUID()
  assert.deepEqual(pipelineTarget(projectId, first), { target: 'project.pipelines', projectId, pipelineInstanceId: first })
  assert.deepEqual(pipelineTarget(otherProjectId, second), { target: 'project.pipelines', projectId: otherProjectId, pipelineInstanceId: second })
})

test('only registered application/type pairs reach the View selector and direct lookups', async () => {
  const h = harness()
  const applicationKey = '@xpert-ai/plugin-loopfactory:loopfactory'
  const allowed = ['coding'].map(projectTypeKey => ({
    projectId: randomUUID(), applicationKey, projectTypeKey, name: projectTypeKey, archived: false
  }))
  const denied = [
    { applicationKey: 'other:loopfactory', projectTypeKey: 'coding' },
    { applicationKey: '@xpert-ai/plugin-loopfactory:other', projectTypeKey: 'coding' },
    { applicationKey, projectTypeKey: 'review' },
    { applicationKey, projectTypeKey: 'delivery' },
    { applicationKey, projectTypeKey: 'other' },
    { applicationKey }, { projectTypeKey: 'review' }, {}
  ].map(row => ({ ...row, projectId: randomUUID(), name: 'private', archived: false }))
  const rows = [...allowed, ...denied]
  h.registry.register(ProjectAccessRuntimeCapability, { async listReadable({ projectIds }) {
    return rows.filter(row => !projectIds || projectIds.includes(row.projectId))
  } })
  const expected = allowed.map(row => row.projectId)
  assert.deepEqual((await h.service.read(actor, {}, h.registry)).projects.map(row => row.projectId), expected)
  const view = new LoopFactoryView(h.service)
  const host = { ...actor, hostType: 'agent', hostId: randomUUID() }
  const { meta } = await view.getViewData(host, DASHBOARD_VIEW, {}, { capabilities: h.registry })
  assert.deepEqual(meta.projects.map(row => row.projectId), expected)
  for (const { projectId } of denied) {
    await assert.rejects(h.service.read(actor, { projectId }, h.registry), /project_not_readable/)
    await assert.rejects(view.getViewData({ ...host, runtimeScope: { projectId } }, DASHBOARD_VIEW, {}, { capabilities: h.registry }), /project_not_readable/)
    await assert.rejects(view.getViewData(host, DASHBOARD_VIEW, { parameters: { projectId } }, { capabilities: h.registry }), /project_not_readable/)
  }
  assert.equal(h.analyticsCalls.length, 0)
})

test('dashboard retrieves one section at a time and rechecks access before every section', async () => {
  const h = harness()
  const preflightSop = 'loopfactory.package-local@1'
  const overview = await h.service.read(actor, { projectId, section: 'overview', preflightSop }, h.registry)
  assert.equal(overview.analytics.status, 'ready')
  assert.equal(overview.runs.total, byInstance.length)
  assert.equal(overview.catalog, null)
  assert.equal(overview.preflight, null)
  assert.equal(h.catalogCalls.length, 0)
  const catalog = await h.service.read(actor, { projectId, section: 'catalog', preflightSop }, h.registry)
  assert.equal(catalog.catalog.status, 'ready')
  assert.equal(catalog.analytics, null)
  assert.equal(catalog.runs, null)
  assert.equal(h.catalogCalls.length, 1)
  const check = await h.service.read(actor, { projectId, section: 'preflight', preflightSop }, h.registry)
  assert.equal(check.preflight.status, 'ready')
  assert.equal(check.catalog, null)
  assert.equal(h.catalogCalls.length, 2)
  assert.equal(h.analyticsCalls.length, 1)
  await assert.rejects(h.service.read(actor, { projectId, section: 'preflight' }, h.registry), /invalid_dashboard_query/)
  await assert.rejects(h.service.read(actor, { projectId, section: 'other' }, h.registry), /invalid_dashboard_query/)
  h.revoke()
  for (const section of ['overview', 'catalog', 'preflight']) {
    await assert.rejects(h.service.read(actor, { projectId, section, preflightSop }, h.registry), /project_not_readable/)
  }
  assert.equal(h.catalogCalls.length, 2)
  assert.equal(h.analyticsCalls.length, 1)
})

test('View refuses a missing host runtime and never reuses a previous caller', async () => {
  const first = harness(), second = harness()
  const view = new LoopFactoryView(new LoopFactoryDashboard())
  const host = { ...actor, hostType: 'agent', runtimeScope: { projectId } }
  await view.getViewData(host, DASHBOARD_VIEW, {}, { capabilities: first.registry })
  await assert.rejects(view.getViewData(host, DASHBOARD_VIEW, {}), /scoped_runtime_required/)
  second.revoke()
  await assert.rejects(view.getViewData(host, DASHBOARD_VIEW, {}, { capabilities: second.registry }), /project_not_readable/)
  await view.getViewData(host, DASHBOARD_VIEW, {}, { capabilities: first.registry })
})

test('portfolio requires an explicit bounded selection and counts an overlapping active block once', async () => {
  const h = harness()
  const { ProjectPipelinePortfolioRuntimeCapability } = await import('@xpert-ai/plugin-sdk')
  const calls = []
  h.registry.register(ProjectPipelinePortfolioRuntimeCapability, { async read(who, input) {
    calls.push(input)
    assert.deepEqual(who, actor)
    const runs = [byInstance[0], { ...byInstance[1], current: { ...current, work: { ...counts, blocked: 0 } } },
      { ...byInstance[2], runState: 'cancelled' }]
    return { snapshotAt: input.window.to, window: input.window, sharedAcrossProjects: 0,
      totals: { current, executions, coverage: { instances: runs.length }, byExecutor: ['secret-actor'] },
      byProject: [{ projectId, byInstance: runs, current, executions, byExecutor: ['secret-actor'] }] }
  } })
  const now = new Date('2026-12-07T08:00:00Z')
  const read = selection => h.service.read(actor, { section: 'portfolio', selection, metric: 'blocked', previous: true, days: 7 }, h.registry, now)
  assert.equal((await read()).portfolio, undefined)
  await assert.rejects(read(projectId + ',' + projectId))
  await assert.rejects(read(projectId + ',' + otherProjectId), /project_not_readable/)
  await assert.rejects(read(Array.from({ length: 51 }, () => randomUUID()).join(',')))
  assert.equal(calls.length, 0)
  const report = await read(projectId)
  assert.deepEqual(calls[0], { projectIds: [projectId], window: { from: '2026-11-23T08:00:00.000Z', to: '2026-11-30T08:00:00.000Z' } })
  assert.equal(report.portfolio.instances, 3)
  assert.equal(report.portfolio.blocked, 2)
  assert.equal(report.portfolio.work, 1)
  assert.equal(report.portfolio.other, 1)
  assert.equal(report.page.total, 2)
  assert.equal(JSON.stringify(report).includes('secret-actor'), false)
  h.revoke()
  await assert.rejects(read(projectId), /project_not_readable/)
  assert.equal(calls.length, 1)
})

test('the local funnel uses unique case milestones, separates unconfirmed gaps and excludes unknown ZIP preferences', async () => {
  const { packageFunnel } = await import('../dist/portfolio.js')
  const rows = byInstance.slice(0, 5)
  const samples = rows.map(({ id }, i) => ({ id, stage: [4, 4, 2, 0, 1][i], started: '2026-01-02T00:00:00Z',
    incomplete: i === 2, extraRounds: i === 0 ? 2 : 0, zipRequested: i === 0 ? true : null, zipVerified: i === 0 }))
  const report = packageFunnel({ byProject: [{ byInstance: rows }] }, { samples, missing: 1, tooLarge: false })
  assert.deepEqual(report.stages.map(s => s.reached), [5, 4, 3, 2, 2])
  assert.equal(report.stages[3].counts.unknown, 1)
  assert.equal(report.median, null)
  assert.equal(report.extraRounds, 2)
  assert.equal(report.revised, 1)
  assert.equal(report.zipVerified, 1)
  assert.equal(report.zipExpected, 1)
  assert.equal(report.formatUnknown, 1)
  assert.deepEqual(report.days, [{ day: '2026-01-02', started: 5, sealed: 2 }])
})
