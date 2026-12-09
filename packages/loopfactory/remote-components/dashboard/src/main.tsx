import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Tabs, TabsList, TabsTrigger, TabsContent, Collapsible, CollapsibleTrigger, CollapsibleContent } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { ArrowUpRight, RefreshCw, ChevronDown } from 'lucide-react'
import type { DashboardData, DashboardSnapshot } from '../../../src/dashboard'
import { connect, data, type Host } from './bridge'
import { fromHost, openPipeline, rememberSelection, type Selection } from './navigation'
import { i18n, sopLabel, stateLabel, type MessageKey } from './i18n'
import { StateChart } from './chart'
import { SetupPanel } from './setup'

function Dashboard() {
  useRemoteLocale(i18n)
  const [host, setHost] = useState<Host | null>(null)
  const [selection, setSelection] = useState<Selection>({ days: 30, page: 1, filter: 'all', tab: 'overview' })
  const [result, setResult] = useState<DashboardData | null>(null)
  const [error, setError] = useState<MessageKey | null>(null)
  const [navError, setNavError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [navigating, setNavigating] = useState(false)
  useEffect(() => connect(next => {
    i18n.setLocale(next.locale)
    setHost(next)
    setSelection(fromHost(next))
  }, () => setRefresh(value => value + 1)), [])
  const scopeKey = host ? `${host.instanceId}:${host.scopeRevision ?? 0}` : ''
  useEffect(() => {
    if (!host) return
    let current = true
    setLoading(true); setError(null); setResult(null)
    void data({ parameters: selection }).then(value => {
      if (current) setResult((value as { meta: DashboardData }).meta)
    }).catch(() => { if (current) setError('readFailed') }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [scopeKey, selection.projectId, selection.days, selection.page, selection.filter, selection.preflightSop, selection.bindingId, refresh])
  const select = async (update: Partial<Selection>) => {
    const next = { ...selection, ...update }
    setSelection(next); setNavError(false)
    if (!host) return
    try { await rememberSelection(host.manifest.key, next) }
    catch { setNavError(true) }
  }
  const navigate = async (instanceId?: string) => {
    if (!result?.selectedProjectId || navigating) return
    setNavigating(true); setNavError(false)
    try { await openPipeline(result.selectedProjectId, instanceId) }
    catch { setNavError(true) }
    finally { setNavigating(false) }
  }
  const snapshot = result?.analytics?.status === 'ready' ? result.analytics.value : null
  const filters: Selection['filter'][] = ['all', 'needsYou', 'running', 'blocked', 'failed', 'unknown', 'completed', 'cancelled']
  return <main className="dashboard p-4 space-y-5" aria-busy={loading}>
    <header className="flex flex-wrap items-center gap-3 border-b pb-4">
      <h1 className="text-lg font-semibold mr-auto">{i18n.t('title')}</h1>
      <div className="min-w-0 max-w-full w-60"><label id="project-label" className="sr-only">{i18n.t('project')}</label>
        <Select value={selection.projectId ?? ''} onValueChange={value => void select({ projectId: value, page: 1, filter: 'all', preflightSop: undefined, bindingId: undefined })} disabled={!result?.projects.length}>
          <SelectTrigger aria-labelledby="project-label" className="w-full"><SelectValue placeholder={i18n.t('chooseProject')} /></SelectTrigger>
          <SelectContent>{result?.projects.map(project => <SelectItem key={project.projectId} value={project.projectId}>{project.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Select value={String(selection.days)} onValueChange={value => void select({ days: Number(value) as Selection['days'], page: 1 })}>
        <SelectTrigger aria-label={i18n.t('window')}><SelectValue /></SelectTrigger>
        <SelectContent>{[7, 30, 90].map(days => <SelectItem key={days} value={String(days)}>{i18n.t('days', { count: days })}</SelectItem>)}</SelectContent>
      </Select>
      <Button variant="outline" onClick={() => setRefresh(value => value + 1)} disabled={loading}><RefreshCw aria-hidden size={16} />{i18n.t('refresh')}</Button>
      <Button onClick={() => void navigate()} disabled={!result?.selectedProjectId || navigating}><ArrowUpRight aria-hidden size={16} />{i18n.t('openPipeline')}</Button>
    </header>
    {navError && <p role="alert" className="text-sm text-destructive">{i18n.t('navigationFailed')}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{i18n.t(error)}</p>}
    {loading && <p role="status" className="py-12 text-center text-muted-foreground">{i18n.t('loading')}</p>}
    {!loading && result && !result.selectedProjectId && <p className="py-12 text-center text-muted-foreground">{i18n.t(result.projects.length ? 'noProject' : 'noProjects')}</p>}
    {!loading && result?.selectedProjectId && <Tabs value={selection.tab} onValueChange={tab => void select({ tab: tab as Selection['tab'] })}>
      <TabsList><TabsTrigger value="overview">{i18n.t('overview')}</TabsTrigger><TabsTrigger value="sops">{i18n.t('sops')}</TabsTrigger></TabsList>
      <TabsContent value="overview" className="space-y-5 mt-5">
        {result.analytics?.status === 'unavailable' && <p role="alert">{i18n.t('analyticsUnavailable')}</p>}
        {snapshot && <>
          <Metrics snapshot={snapshot} onHuman={() => void select({ filter: 'needsYou', page: 1 })} />
          <div className="dashboard-charts border-y py-4">
            <StateChart counts={workCounts(snapshot)} title={i18n.t('currentStates')} empty={i18n.t('noNodes')} themeKey={host?.theme}
              onSelect={key => void select({ filter: key as Selection['filter'], page: 1 })} />
            <StateChart counts={attemptCounts(snapshot)} title={i18n.t('attemptStates')} empty={i18n.t('noAttempts')} themeKey={host?.theme} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">{i18n.t('runs')}</h2>
            <Select value={selection.filter} onValueChange={filter => void select({ filter: filter as Selection['filter'], page: 1 })}>
              <SelectTrigger aria-label={i18n.t('filter')}><SelectValue /></SelectTrigger>
              <SelectContent>{filters.map(filter => <SelectItem key={filter} value={filter}>{filter === 'all' ? i18n.t('all') : filter === 'needsYou' ? i18n.t('needsYouFilter') : stateLabel(filter)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {result.runs?.items.length ? <div className="max-w-full overflow-x-auto"><table className="w-full text-sm text-left">
            <thead className="text-muted-foreground border-b"><tr>{(['runTitle', 'state', 'work', 'needsYou', 'attempts'] as const).map(key => <th className="p-2 font-medium whitespace-nowrap" key={key}>{i18n.t(key)}</th>)}<th aria-label={i18n.t('openRun')} /></tr></thead>
            <tbody>{result.runs.items.map(run => <tr key={run.id} className="border-b">
              <td className="p-2 min-w-48"><span className="font-medium break-words">{run.title}</span><div className="text-xs text-muted-foreground break-all">{run.templateKey} · {i18n.t('version', { version: run.templateVersion })}</div></td>
              <td className="p-2 whitespace-nowrap">{stateLabel(run.runState)}</td><td className="p-2 tabular-nums">{i18n.number(run.current.work.completed)} / {i18n.number(run.current.work.total)}</td>
              <td className="p-2 tabular-nums">{i18n.number(run.current.needsYou)}</td><td className="p-2 tabular-nums">{i18n.number(run.executions.attempts.total)}</td>
              <td className="p-2"><Button variant="outline" size="sm" disabled={navigating} onClick={() => void navigate(run.id)} aria-label={`${i18n.t('openRun')}: ${run.title}`}>{i18n.t('openRun')}<ArrowUpRight size={16} aria-hidden /></Button></td>
            </tr>)}</tbody>
          </table></div> : <p className="py-6 text-sm text-muted-foreground">{i18n.t('noRuns')}</p>}
          {result.runs && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{i18n.t('pagination', { page: result.runs.page, pages: Math.max(1, Math.ceil(result.runs.total / result.runs.pageSize)), total: result.runs.total })}</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" disabled={result.runs.page <= 1} onClick={() => void select({ page: result.runs!.page - 1 })}>{i18n.t('previous')}</Button>
              <Button size="sm" variant="outline" disabled={result.runs.page * result.runs.pageSize >= result.runs.total} onClick={() => void select({ page: result.runs!.page + 1 })}>{i18n.t('next')}</Button></div>
          </div>}
          <p className="text-xs text-muted-foreground">{i18n.t('snapshot', { time: date(snapshot.snapshotAt) })}</p>
          <Coverage snapshot={snapshot} />
        </>}
      </TabsContent>
      <TabsContent value="sops" className="space-y-4 mt-5">
        <p className="text-sm text-muted-foreground">{i18n.t('discoveryOnly')}</p>
        {result.catalog?.status === 'unavailable' && <p role="alert">{i18n.t('catalogUnavailable')}</p>}
        {result.catalog?.status === 'ready' && <ul className="divide-y">{result.catalog.value.sops.map(sop => <li key={sop.key} className="py-4 space-y-2">
          <div className="flex flex-wrap justify-between gap-2"><h2 className="font-medium">{sopLabel(sop.key)}</h2><Badge variant="secondary">{i18n.t(sop.status === 'pending-acceptance' ? 'pending' : sop.availability === 'in-project-catalog' ? 'available' : 'notAvailable')}</Badge></div>
          <div className="text-xs text-muted-foreground break-all">{sop.templates.map(template => template.templateRef).join(' · ') || sop.key}</div>
          <Button variant="outline" size="sm" onClick={() => void select({ preflightSop: sop.key, bindingId: undefined })}>{i18n.t('checkSetup')}</Button>
          {selection.preflightSop === sop.key && <SetupPanel report={result.preflight} bindingId={selection.bindingId} onBinding={bindingId => void select({ bindingId })} onError={() => setNavError(true)} />}
        </li>)}</ul>}
        <p className="text-xs text-muted-foreground">{i18n.t('missingCatalog')}</p>
      </TabsContent>
    </Tabs>}
  </main>
}
const date = (value: string) => i18n.date(value, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
const workCounts = (s: DashboardSnapshot) => ({ running: s.current.work.running, completed: s.current.work.completed, blocked: s.current.work.blocked, failed: s.current.work.failed, cancelled: s.current.work.cancelled, unknown: s.current.work.unknown })
const attemptCounts = (s: DashboardSnapshot) => ({ queued: s.executions.attempts.queued, running: s.executions.attempts.running, waiting: s.executions.attempts.waiting ?? 0, succeeded: s.executions.attempts.succeeded, failed: s.executions.attempts.failed, cancelled: s.executions.attempts.cancelled, unknown: s.executions.attempts.unknown })
function Metrics({ snapshot: s, onHuman }: { snapshot: DashboardSnapshot; onHuman: () => void }) {
  const a = s.executions.attempts
  return <section aria-label={i18n.t('overview')} className="space-y-3"><dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
    <div><dt className="text-sm text-muted-foreground">{i18n.t('instances')}</dt><dd className="text-2xl tabular-nums">{i18n.number(s.coverage.instances)}</dd></div>
    <div><dt className="text-sm text-muted-foreground">{i18n.t('needsYou')}</dt><dd><Button variant="link" className="p-0 text-2xl tabular-nums h-auto" onClick={onHuman} aria-label={`${i18n.t('needsYou')}: ${i18n.number(s.current.needsYou)}`}>{i18n.number(s.current.needsYou)}</Button></dd></div>
    <div><dt className="text-sm text-muted-foreground">{i18n.t('active')}</dt><dd className="text-2xl tabular-nums">{i18n.number(s.current.work.running)}</dd></div>
    <div><dt className="text-sm text-muted-foreground">{i18n.t('success')}</dt><dd className="text-2xl tabular-nums">{a.successRate === null ? i18n.t('unavailable') : i18n.number(a.successRate, { style: 'percent', maximumFractionDigits: 1 })}</dd><div className="text-xs text-muted-foreground">{i18n.t('rateDenominator', { succeeded: a.succeeded, terminal: a.terminal })}</div></div>
  </dl><p className="text-sm text-muted-foreground">{i18n.t('noAcceptance')}</p></section>
}
function Coverage({ snapshot: s }: { snapshot: DashboardSnapshot }) {
  return <Collapsible><CollapsibleTrigger asChild><Button variant="ghost" size="sm">{i18n.t('coverage')}<ChevronDown size={16} aria-hidden /></Button></CollapsibleTrigger>
    <CollapsibleContent className="space-y-2 text-xs text-muted-foreground pt-2">
      <p>{i18n.t('currentScope')}</p><p>{i18n.t('executionScope')}</p><p>{i18n.t('range', { from: date(s.window.from), to: date(s.window.to) })}</p>
      <p>{i18n.t('coverageText', { missingRounds: s.coverage.instancesWithoutCurrentRound, missingStarts: s.coverage.attemptsWithoutStartTime, outside: s.coverage.attemptsOutsideWindow })}</p>
      <p>{i18n.t('absentMetrics')}</p>
    </CollapsibleContent></Collapsible>
}
createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><Dashboard /></RemoteI18nProvider>)
