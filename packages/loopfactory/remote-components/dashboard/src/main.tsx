import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton,
  Tabs, TabsList, TabsTrigger, TabsContent } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { FolderSearch, LayoutDashboard, RefreshCw, Workflow } from 'lucide-react'
import { connect, type Host } from './bridge'
import { fromHost, openPipeline, rememberSelection, type Selection } from './navigation'
import { i18n } from './i18n'
import { ProjectSelect } from './project-select'
import { useDashboard } from './use-dashboard'
import { Overview } from './overview'
import { Sops } from './sops'

function Dashboard() {
  useRemoteLocale(i18n)
  const [host, setHost] = useState<Host | null>(null)
  const [selection, setSelection] = useState<Selection>({ days: 30, page: 1, filter: 'all', tab: 'overview' })
  const [navError, setNavError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [navigating, setNavigating] = useState(false)
  useEffect(() => connect(next => {
    i18n.setLocale(next.locale)
    setHost(next)
    setSelection(fromHost(next))
  }, () => setRefresh(value => value + 1)), [])
  const scopeKey = host ? `${host.instanceId}:${host.scopeRevision ?? 0}` : ''
  const { result, projects, loading, error, report, checking } = useDashboard(scopeKey, selection, refresh)
  const select = async (update: Partial<Selection>) => {
    const next = { ...selection, ...update }
    setSelection(next); setNavError(false)
    if (!host) return
    try { await rememberSelection(host.manifest.key, next) }
    catch { setNavError(true) }
  }
  const navigate = async (instanceId: string) => {
    if (!result?.selectedProjectId || navigating) return
    setNavigating(true); setNavError(false)
    try { await openPipeline(result.selectedProjectId, instanceId) }
    catch { setNavError(true) }
    finally { setNavigating(false) }
  }
  return <main className="dashboard p-4 space-y-4" aria-busy={loading}>
    <header className="flex flex-wrap items-center gap-2">
      <h1 className="flex items-center gap-2 mr-auto text-lg font-semibold">
        <LayoutDashboard className="size-5 text-primary" aria-hidden />{i18n.t('title')}
      </h1>
      <ProjectSelect key={scopeKey} projects={projects} value={selection.projectId}
        onSelect={projectId => void select({ projectId, page: 1, filter: 'all', preflightSop: undefined, bindingId: undefined })} />
      <Button variant="outline" size="icon" aria-label={i18n.t('refresh')} title={i18n.t('refresh')}
        disabled={loading} onClick={() => setRefresh(value => value + 1)}>
        <RefreshCw aria-hidden className={loading ? 'size-4 motion-safe:animate-spin' : 'size-4'} />
      </Button>
    </header>
    {navError && <p role="alert" className="text-sm text-destructive">{i18n.t('navigationFailed')}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{i18n.t('readFailed')}</p>}
    {!selection.projectId ? loading ? <Loading /> : result && <><div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
      <FolderSearch className="mx-auto mb-3 size-7" aria-hidden />{i18n.t(projects.length ? 'noProject' : 'noProjects')}
    </div>
    <Sops selection={selection} select={select} report={undefined} checking={false} onError={() => setNavError(true)} />
    </> : <Tabs value={selection.tab} onValueChange={tab => void select({ tab: tab === 'sops' ? 'sops' : 'overview' })}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="overview"><LayoutDashboard aria-hidden />{i18n.t('overview')}</TabsTrigger>
          <TabsTrigger value="sops"><Workflow aria-hidden />{i18n.t('sops')}</TabsTrigger>
        </TabsList>
        {selection.tab === 'overview' && <Select value={String(selection.days)}
          onValueChange={value => void select({ days: value === '7' ? 7 : value === '90' ? 90 : 30, page: 1 })}>
          <SelectTrigger size="sm" aria-label={i18n.t('window')}><SelectValue /></SelectTrigger>
          <SelectContent>{[7, 30, 90].map(days => <SelectItem key={days} value={String(days)}>{i18n.t('days', { count: days })}</SelectItem>)}</SelectContent>
        </Select>}
      </div>
      <TabsContent value="overview" className="mt-2 space-y-4">
        {loading && <Loading />}
        {result && <Overview result={result} selection={selection} select={select} navigate={navigate} navigating={navigating} />}
      </TabsContent>
      <TabsContent value="sops" className="mt-2 space-y-3">
        {!error && <Sops key={selection.projectId} catalog={result?.catalog} selection={selection} select={select}
          report={report} checking={checking} onError={() => setNavError(true)} />}
      </TabsContent>
    </Tabs>}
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
