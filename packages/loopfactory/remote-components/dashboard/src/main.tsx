import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton,
  Tabs, TabsList, TabsTrigger, TabsContent } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { Activity, CalendarDays, ChartColumn, FolderSearch, Info, LayoutDashboard, RefreshCw, Workflow } from 'lucide-react'
import { connect, type Host } from './bridge'
import { fromHost, openPipeline, rememberSelection, type Selection } from './navigation'
import { i18n } from './i18n'
import { ProjectSelect } from './project-select'
import { useDashboard } from './use-dashboard'
import { Portfolio, PortfolioScope, portfolioProjects } from './portfolio'
import { Overview } from './overview'
import { Sops } from './sops'

function Dashboard() {
  useRemoteLocale(i18n)
  const [host, setHost] = useState<Host | null>(null)
  const [selection, setSelection] = useState<Selection>({ days: 30, page: 1, filter: 'all', tab: 'portfolio' })
  const [navError, setNavError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [navigating, setNavigating] = useState(false)
  useEffect(() => connect(next => {
    i18n.setLocale(next.locale)
    setHost(next)
    setSelection(fromHost(next))
  }, () => setRefresh(value => value + 1)), [])
  const scopeKey = host ? `${host.instanceId}:${host.scopeRevision ?? 0}` : ''
  const { portfolio: snapshot, overview, catalog, projects, loading, error, report, checking, onFailure } =
    useDashboard(scopeKey, selection, refresh)
  const select = async (update: Partial<Selection>) => {
    const next = { ...selection, ...update }
    setSelection(next); setNavError(false)
    if (!host) return
    try { await rememberSelection(host.manifest.key, next) }
    catch { setNavError(true) }
  }
  const navigate = async (instanceId: string, projectId = overview?.selectedProjectId) => {
    if (!projectId || navigating) return
    setNavigating(true); setNavError(false)
    try { await openPipeline(projectId, instanceId) }
    catch { setNavError(true) }
    finally { setNavigating(false) }
  }
  const portfolio = selection.tab === 'portfolio'
  const options = portfolioProjects(snapshot?.projects ?? projects)
  const ids = selection.selection ? selection.selection.split(',') : []
  const showScope = portfolio && ids.length > 0 && options.length > 0
  const period = portfolio && selection.previous ? -selection.days : selection.days
  const changeProject = (projectId: string) => void select({
    projectId, page: 1, filter: 'all', preflightSop: undefined, bindingId: undefined
  })
  return <main className="dashboard p-4" aria-busy={loading}>
    <Tabs activationMode="manual" value={selection.tab} onValueChange={tab => void select({
      tab: tab === 'sops' ? 'sops' : tab === 'portfolio' ? 'portfolio' : 'overview',
      ...(tab === 'portfolio' && selection.projectId && !selection.selection && projects.some(p => p.projectId === selection.projectId && !p.archived)
        ? { selection: selection.projectId } : {})
    })}>
      <header className="lf-header">
        <h1><span><LayoutDashboard aria-hidden /></span>{i18n.t('title')}</h1>
        {(showScope || !portfolio) && <div className="lf-filters">
          {portfolio
            ? <PortfolioScope key={scopeKey} projects={options} selected={ids} select={select} />
            : <ProjectSelect key={scopeKey} projects={projects} value={selection.projectId} onSelect={changeProject} />}
          {selection.tab !== 'sops' && <Select value={String(period)}
            onValueChange={value => void select({
              days: Math.abs(Number(value)) as Selection['days'], page: 1,
              ...(portfolio ? { previous: Number(value) < 0 } : {})
            })}>
            <SelectTrigger aria-label={i18n.t(portfolio ? 'historyWindow' : 'window')}
              aria-describedby={showScope ? 'period-help' : undefined}>
              <CalendarDays aria-hidden /><SelectValue />
            </SelectTrigger>
            <SelectContent>{(portfolio ? [7, 30, 90, -7, -30, -90] : [7, 30, 90]).map(days =>
              <SelectItem key={days} value={String(days)}>
                {i18n.t(!portfolio ? 'days' : days > 0 ? 'defaultWindow' : 'precedingWindow', { count: Math.abs(days) })}
              </SelectItem>)}
            </SelectContent>
          </Select>}
        </div>}
        <Button variant="outline" size="icon" className="lf-refresh" aria-label={i18n.t('refresh')} title={i18n.t('refresh')}
          disabled={loading} onClick={() => setRefresh(value => value + 1)}>
          <RefreshCw aria-hidden className={loading ? 'size-4 motion-safe:animate-spin' : 'size-4'} />
        </Button>
        <div className="lf-nav">
          <TabsList variant="line" aria-label={i18n.t('title')}>
            <TabsTrigger value="portfolio"><ChartColumn aria-hidden />{i18n.t('portfolio')}</TabsTrigger>
            <TabsTrigger value="overview"><Activity aria-hidden />{i18n.t('overview')}</TabsTrigger>
            <TabsTrigger value="sops"><Workflow aria-hidden />{i18n.t('sops')}</TabsTrigger>
          </TabsList>
          {showScope && <span id="period-help"><Info aria-hidden />{i18n.t('timeTip')}</span>}
        </div>
      </header>
      {navError && <p role="alert" className="text-sm text-destructive">{i18n.t('navigationFailed')}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{i18n.t('readFailed')}</p>}
      {/* Keep loaded panels mounted so tab changes also preserve drill-downs and in-flight reports. */}
      <TabsContent value="portfolio" forceMount hidden={!portfolio} className="mt-2">
        {portfolio && loading && <Loading />}
        {error && <Button variant="outline" onClick={() => {
          setRefresh(value => value + 1)
          void select({ selection: undefined })
        }}>{i18n.t('reselect')}</Button>}
        {snapshot && <Portfolio key={snapshot.portfolio?.snapshotAt ?? scopeKey} projects={options} result={snapshot} selection={selection}
          select={select} navigate={navigate} onFailure={onFailure} />}
        {snapshot && !options.length && <Sops selection={selection} select={select}
          report={undefined} checking={false} onError={() => setNavError(true)} />}
      </TabsContent>
      <TabsContent value="overview" forceMount hidden={selection.tab !== 'overview'} className="mt-2 space-y-4">
        {selection.tab === 'overview' && loading && <Loading />}
        {overview && !selection.projectId && <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <FolderSearch className="mx-auto mb-3 size-7" aria-hidden />{i18n.t(projects.length ? 'noProject' : 'noProjects')}
        </div>}
        {overview && selection.projectId && <Overview result={overview} selection={selection} select={select} navigate={navigate} navigating={navigating} />}
      </TabsContent>
      <TabsContent value="sops" forceMount hidden={selection.tab !== 'sops'} className="mt-2 space-y-3">
        {!error && <Sops key={JSON.stringify([scopeKey, selection.projectId])} catalog={catalog} selection={selection} select={select}
          report={report} checking={checking} onError={() => setNavError(true)} />}
      </TabsContent>
    </Tabs>
  </main>
}

function Loading() {
  return <div role="status" className="space-y-3">
    <p className="text-sm text-muted-foreground">{i18n.t('loading')}</p>
    <div className="grid grid-cols-2 gap-3">
      {[1,2,3,4].map(key => <Skeleton key={key} className="h-20 rounded-lg" />)}
    </div>
  </div>
}

createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><Dashboard /></RemoteI18nProvider>)
