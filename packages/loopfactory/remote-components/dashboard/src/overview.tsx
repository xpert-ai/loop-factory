import React from 'react'
import { Badge, Button, Card, Collapsible, CollapsibleTrigger, CollapsibleContent, Progress,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@xpert-ai/plugin-shadcn-ui'
import { Activity, ArrowUpRight, ChevronDown, CircleCheck, Hand, Workflow } from 'lucide-react'
import type { DashboardData, DashboardSnapshot } from '../../../src/dashboard'
import { i18n, stateLabel } from './i18n'
import type { Selection } from './navigation'
import { StateChart } from './chart'

const filters: Selection['filter'][] = ['all', 'needsYou', 'running', 'blocked', 'failed', 'unknown', 'completed', 'cancelled']

export function Overview({ result, selection, select, navigate, navigating }: {
  result: DashboardData; selection: Selection; select: (update: Partial<Selection>) => void
  navigate: (instanceId: string) => void; navigating: boolean
}) {
  if (result.analytics?.status !== 'ready') return <p role="alert">{i18n.t('analyticsUnavailable')}</p>
  const s = result.analytics.value, work = s.current.work, a = s.executions.attempts, runs = result.runs
  const filterBy = (filter: Selection['filter']) => select({ filter, page: 1 })
  const metrics = [
    { title: i18n.t('instances'), icon: Workflow, value: i18n.number(s.coverage.instances) },
    { title: i18n.t('active'), icon: Activity, value: i18n.number(work.running) },
    { title: i18n.t('needsYou'), icon: Hand, value: i18n.number(s.current.needsYou), action: () => filterBy('needsYou') },
    { title: i18n.t('success'), icon: CircleCheck, value: a.successRate === null ? i18n.t('unavailable')
      : i18n.number(a.successRate, { style: 'percent', maximumFractionDigits: 1 }) }
  ]
  return <>
    <dl className="metric-strip grid grid-cols-2 gap-y-3 rounded-xl border bg-muted/30 py-3">
      {metrics.map(({ title, icon: Icon, value, action }) => <div key={title} className="min-w-0 px-3">
        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon aria-hidden className="size-3.5 shrink-0" />{title}</dt>
        <dd className="mt-1 text-xl font-semibold leading-tight tabular-nums">
          {action ? <button type="button" onClick={action} aria-label={`${title}: ${value}`}
            className="flex items-center gap-1 rounded-sm hover:underline">{value}<ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden /></button> : value}
        </dd>
      </div>)}
    </dl>
    <div className="dashboard-charts grid gap-3">
      <StateChart title={i18n.t('currentStates')} empty={i18n.t('noNodes')} onSelect={filterBy}
        counts={{ completed: work.completed, running: work.running, blocked: work.blocked, failed: work.failed, cancelled: work.cancelled, unknown: work.unknown }} />
      <StateChart title={i18n.t('attemptStates')} empty={i18n.t('noAttempts')}
        counts={{ succeeded: a.succeeded, failed: a.failed, running: a.running, queued: a.queued, waiting: a.waiting ?? 0, cancelled: a.cancelled, unknown: a.unknown }} />
    </div>
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">{i18n.t('runs')}<Badge variant="secondary">{i18n.number(runs?.total ?? 0)}</Badge></h2>
        <Select value={selection.filter} onValueChange={filter => filterBy(filter as Selection['filter'])}>
          <SelectTrigger size="sm" aria-label={i18n.t('filter')}><SelectValue /></SelectTrigger>
          <SelectContent>{filters.map(filter => <SelectItem key={filter} value={filter}>{filter === 'all' ? i18n.t('all') : filter === 'needsYou' ? i18n.t('needsYouFilter') : stateLabel(filter)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {runs?.items.length ? runs.items.map(run => {
        const { completed, total } = run.current.work
        return <Card key={run.id} size="sm" className="gap-3 px-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0 grow basis-52">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold wrap-anywhere">{run.title}</h3>
                <Badge variant={run.runState === 'failed' ? 'destructive' : 'secondary'}>{stateLabel(run.runState)}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground wrap-anywhere">{run.templateKey} · {i18n.t('version', { version: run.templateVersion })}</p>
            </div>
            <Button variant="outline" size="sm" disabled={navigating} onClick={() => navigate(run.id)} aria-label={`${i18n.t('openRun')}: ${run.title}`}>
              {i18n.t('openRun')}<ArrowUpRight aria-hidden /></Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums">
            <div className="flex items-center grow basis-44 gap-2">
              <span>{i18n.t('completed')}</span><Progress value={total ? completed / total * 100 : 0}
                aria-label={i18n.t('work')} aria-valuetext={`${completed} / ${total}`} className="flex-1 h-1.5" />
              <strong className="text-foreground">{i18n.number(completed)} / {i18n.number(total)}</strong>
            </div>
            <span>{i18n.t('needsYouFilter')} <strong className="text-foreground">{i18n.number(run.current.needsYou)}</strong></span>
            <span>{i18n.t('attempts')} <strong className="text-foreground">{i18n.number(run.executions.attempts.total)}</strong></span>
          </div>
        </Card>
      }) : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{i18n.t('noRuns')}</p>}
      {runs && runs.total > runs.pageSize && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{i18n.t('pagination', { page: runs.page, pages: Math.ceil(runs.total / runs.pageSize), total: runs.total })}</span>
        <div className="flex gap-2"><Button size="sm" variant="outline" disabled={runs.page <= 1} onClick={() => select({ page: runs.page - 1 })}>{i18n.t('previous')}</Button>
          <Button size="sm" variant="outline" disabled={runs.page * runs.pageSize >= runs.total} onClick={() => select({ page: runs.page + 1 })}>{i18n.t('next')}</Button></div>
      </div>}
    </section>
    <footer className="space-y-1 text-xs text-muted-foreground">
      <p>{i18n.t('rateDenominator', { succeeded: a.succeeded, terminal: a.terminal })} · {i18n.t('noAcceptance')}</p>
      <p>{i18n.t('snapshot', { time: date(s.snapshotAt) })}</p>
      <Coverage snapshot={s} />
    </footer>
  </>
}

const date = (value: string) => i18n.date(value, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
function Coverage({ snapshot: s }: { snapshot: DashboardSnapshot }) {
  return <Collapsible><CollapsibleTrigger asChild><Button variant="ghost" size="sm">{i18n.t('coverage')}<ChevronDown size={16} aria-hidden /></Button></CollapsibleTrigger>
    <CollapsibleContent className="space-y-2 text-xs text-muted-foreground pt-2">
      <p>{i18n.t('currentScope')}</p><p>{i18n.t('executionScope')}</p><p>{i18n.t('range', { from: date(s.window.from), to: date(s.window.to) })}</p>
      <p>{i18n.t('coverageText', { missingRounds: s.coverage.instancesWithoutCurrentRound, missingStarts: s.coverage.attemptsWithoutStartTime, outside: s.coverage.attemptsOutsideWindow })}</p>
      <p>{i18n.t('absentMetrics')}</p>
    </CollapsibleContent></Collapsible>
}
