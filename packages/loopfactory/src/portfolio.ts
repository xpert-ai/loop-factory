import type { ProjectPipelinePortfolio } from '@xpert-ai/contracts'
import type { PackageSample } from '@loopfactory/coding-project'

type Project = ProjectPipelinePortfolio['byProject'][number]
type Run = Project['byInstance'][number]
export type Metric = 'all' | 'active' | 'blocked' | 'human'
export const template = (run: Run) => `${run.templateKey}@${run.templateVersion}`
const active = (row: Run) => row.runState === 'active'
const blocked = (row: Run) => active(row) && row.current.business.blocked > 0
const count = (rows: Run[]) => {
  const stalled = rows.filter(blocked)
  const work = stalled.filter(row => row.current.work.blocked > 0).length
  return { instances: rows.length, active: rows.filter(active).length, blocked: stalled.length, work,
    other: stalled.length - work, completed: rows.filter(row => row.runState === 'completed').length,
    cancelled: rows.filter(row => row.runState === 'cancelled').length,
    human: rows.reduce((sum, row) => sum + row.current.needsYou, 0) }
}

export function summarize(report: ProjectPipelinePortfolio) {
  const { executions, coverage, current, modelUsage } = report.totals
  const instances = report.byProject.flatMap(p => p.byInstance)
  const templates = new Map<string, Run[]>()
  for (const run of instances) {
    const key = template(run)
    const group = templates.get(key) ?? []
    group.push(run)
    templates.set(key, group)
  }
  return {
    snapshotAt: report.snapshotAt, window: report.window, shared: report.sharedAcrossProjects,
    executions, coverage, running: current.work.running, modelUsage, ...count(instances),
    projects: report.byProject.map(({ projectId, byInstance, executions, modelUsage }) => ({
      key: projectId, ...count(byInstance), failures: executions.attempts.failed, total: executions.attempts.terminal,
      retries: executions.attempts.retries, calls: modelUsage?.calls ?? null, tokens: modelUsage?.totalTokens ?? null
    })),
    templates: [...templates].map(([key, rows]) => ({ key, ...count(rows) }))
  }
}

export function runPage(report: ProjectPipelinePortfolio, metric: Metric, group: string | undefined, current: number) {
  const matching = report.byProject.flatMap(p => p.byInstance.flatMap(run => {
    if (group && group !== p.projectId && group !== template(run)) return []
    if (metric === 'active' && !active(run) || metric === 'blocked' && !blocked(run) ||
      metric === 'human' && !run.current.needsYou) return []
    return [{ id: run.id, projectId: p.projectId, title: run.title, state: run.runState, blocked: blocked(run),
      work: blocked(run) && run.current.work.blocked > 0, human: run.current.needsYou, template: template(run) }]
  })).sort((a, b) => Number(b.blocked) - Number(a.blocked) || Number(b.work) - Number(a.work) || a.id.localeCompare(b.id))
  const size = 6, page = Math.min(current, Math.max(1, Math.ceil(matching.length / size)))
  return { items: matching.slice((page - 1) * size, page * size), total: matching.length, page, size }
}

export function packageFunnel(report: ProjectPipelinePortfolio, cohort: { samples: PackageSample[]; missing: number; tooLarge: boolean }) {
  const states = new Map(report.byProject.flatMap(p => p.byInstance.map(r => [r.id, r.runState] as const)))
  const { samples, missing, tooLarge } = cohort
  const stages = Array.from({ length: 5 }, (_, index) => {
    const gap = samples.filter(s => s.stage === index - 1)
    const counts = { processing: 0, rework: 0, cancelled: 0, ended: 0, unknown: 0 }
    for (const item of gap) {
      const state = states.get(item.id)
      if (item.incomplete) counts.unknown++
      else if (state === 'active' || state === 'paused') counts.processing++
      else if (state === 'awaiting_new_subject') counts.rework++
      else if (state === 'cancelled') counts.cancelled++
      else if (state === 'failed') counts.ended++
      else counts.unknown++
    }
    return { reached: samples.filter(s => s.stage >= index).length, gap: gap.length, counts }
  })
  const receipts = samples.filter(s => s.stage === 4)
  const durations = receipts.flatMap(s => {
    const value = s.receiptFileAt ? Date.parse(s.receiptFileAt) - Date.parse(s.started) : NaN
    return Number.isFinite(value) && value >= 0 ? [value] : []
  }).sort((a, b) => a - b)
  const middle = Math.floor(durations.length / 2)
  const days = new Map<string, { day: string; started: number; sealed: number }>()
  for (const s of samples) {
    const day = s.started.slice(0, 10)
    const item = days.get(day) ?? { day, started: 0, sealed: 0 }
    item.started++
    if (s.stage === 4) item.sealed++
    days.set(day, item)
  }
  const ages = samples.filter(s => s.stage < 4 && ['active', 'awaiting_new_subject', 'paused'].includes(states.get(s.id) ?? ''))
    .map(s => Date.parse(report.snapshotAt) - Date.parse(s.started)).filter(ms => Number.isFinite(ms) && ms >= 0)
  return { stages, missing, tooLarge, oldestOpen: ages.length ? Math.max(...ages) : null, incomplete: samples.filter(s => s.incomplete).length,
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    extraRounds: samples.reduce((n, s) => n + s.extraRounds, 0),
    revised: samples.filter(s => s.extraRounds > 0).length, waiting: samples.filter(s => states.get(s.id) === 'awaiting_new_subject').length,
    zipReady: receipts.filter(s => s.zipReady).length, zipExpected: receipts.filter(s => s.zipRequested).length, zipVerified: receipts.filter(s => s.zipVerified).length,
    formatUnknown: receipts.filter(s => s.zipRequested === null).length,
    median: durations.length ? (durations[middle] + durations[Math.floor((durations.length - 1) / 2)]) / 2 : null,
    timeSamples: durations.length }
}
