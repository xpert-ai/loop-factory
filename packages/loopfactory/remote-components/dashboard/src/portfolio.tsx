import React, { useState } from 'react'
import { Button, Checkbox, Input, Popover, PopoverContent, PopoverTrigger, Select, SelectContent,
  SelectItem, SelectTrigger, SelectValue } from '@xpert-ai/plugin-shadcn-ui'
import { Activity, ArrowUpRight, ChartColumn, ChartNoAxesCombined, ChevronDown, CirclePause, Folders, GitBranch,
  Hand, Timer, RotateCw, Gauge, Cpu, Braces, Waypoints } from 'lucide-react'
import { sopLabel, stateLabel, type MessageKey } from './i18n'
import type { DashboardData } from '../../../src/dashboard'
import type { Metric } from '../../../src/portfolio'
import type { Selection } from './navigation'
import { Panel, t, number, pct, duration, dateTime, Pager, useReport, type Snapshot } from './report-ui'
import { PackageReport } from './package-report'

type Props = {
  result: DashboardData
  selection: Selection
  select: (update: Partial<Selection>) => Promise<void>
  navigate: (instance: string, projectId: string) => Promise<void>
  onFailure: () => void
}
const metricLabels: Record<Metric, MessageKey> = { all: 'instanceCount', active: 'liveCount', blocked: 'stallCount', human: 'humanCount' }
const sop = (key: string) => {
  const [name, version] = key.split('@')
  return `${sopLabel(name + '@' + version.split('.')[0])} · ${version}`
}

export function PortfolioScope({ projects, selected, select }: {
  projects: DashboardData['projects']; selected: string[]; select: Props['select']
}) {
  const [ids, setIds] = useState(selected)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const label = selected.length === 1 ? projects.find(p => p.projectId === selected[0])?.name : t('scopeCount', { count: selected.length })
  const form = <div className="lf-choice">
    <p>{t('scopeTip')}</p>
    <Input placeholder={t('searchScope')} aria-label={t('searchScope')} value={search} onChange={e => setSearch(e.target.value)} />
    <div className="lf-line"><Button size="sm" variant="outline" disabled={projects.length > 50}
      onClick={() => setIds(projects.map(p => p.projectId))}>{t('allReadable')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setIds([])}>{t('clearScope')}</Button></div>
    <div className="lf-options">{projects.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase())).map(({ projectId, name }) =>
      <label key={projectId}><Checkbox checked={ids.includes(projectId)} disabled={ids.length >= 50 && !ids.includes(projectId)}
        onCheckedChange={value => setIds(value ? [...ids, projectId] : ids.filter(id => id !== projectId))} />{name}</label>)}</div>
    <div className="lf-line"><span>{t('scopeCount', { count: ids.length })} / 50</span>
      <Button size="sm" disabled={!ids.length} onClick={() => {
        setOpen(false)
        void select({ selection: ids.join(','), page: 1 })
      }}>{t('applyScope')}</Button></div>
  </div>
  return !selected.length ? <Panel icon={Folders} title={t('chooseScope')}>{form}</Panel> :
    <Popover open={open} onOpenChange={value => { setOpen(value); setIds(selected); setSearch('') }}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="lf-scope" title={label}>
          <Folders aria-hidden /><span className="sr-only">{t('chooseScope')}</span>
          <span className="truncate">{label ?? t('chooseScope')}</span><ChevronDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} aria-label={t('chooseScope')}
        className="lf-report w-[min(390px,92vw)] max-h-(--radix-popover-content-available-height) overflow-y-auto">{form}</PopoverContent>
    </Popover>
}

function History({ summary: s, names }: { summary: Snapshot; names: Map<string, string> }) {
  const { attempts: a, timing: time } = s.executions
  const u = s.modelUsage
  return <Panel title={t('historyTitle')} icon={Gauge} tools={<span>{dateTime(s.window.from)} – {dateTime(s.window.to)}</span>}>
    <div className="lf-metrics">
      <div><label><Activity />{t('terminalRate')}</label><strong>{pct(a.successRate)}</strong><span>{number(a.succeeded)} / {number(a.terminal)}</span></div>
      <div><label><RotateCw />{t('techRetry')}</label><strong>{number(a.retries)}</strong><span>{t('unknownAttempts', { count: a.unclassifiedAttempts ?? "—" })}</span></div>
      <div><label><Timer />{t('medianLabel')}</label><strong>{duration(time.medianMs)}</strong><span>P95 {duration(time.p95Ms)} · {t('endSamples', { count: time.samples })}</span></div>
      <div><label><Cpu />{t('nativeCalls')}</label><strong>{number(u?.calls)}</strong><span>{t('usageRatio')} {number(u?.executionsWithRecords)} / {number(u?.requestedExecutions)}</span></div>
      <div><label><Braces />{t('nativeTokens')}</label><strong>{number(u?.totalTokens)}</strong><span>{t('nativeTokens')} · {u && (u.truncated || u.executionsWithRecords < u.requestedExecutions) ? t('usagePartial') : t('nativeCalls')}</span></div>
    </div>
    <details><summary>{t('execDetail')}</summary><div className="lf-scroll"><table>
      <thead><tr>{(['project', 'failedOf', 'techRetry', 'nativeCalls', 'nativeTokens'] as const).map(k => <th key={k}>{t(k)}</th>)}</tr></thead>
      <tbody>{s.projects.map(row => <tr key={row.key}><td>{names.get(row.key)}</td><td>{row.failures} / {row.total}</td><td>{row.retries}</td>
        <td>{number(row.calls)}</td><td>{number(row.tokens)}</td></tr>)}</tbody></table></div></details>
    <details><summary>{t('coverageText')}</summary><div className="lf-notes">
      <p>{t('coverageHint')} {t('modelScope')}</p>
      <p>{t('noRows')} {s.projects.filter(p => !p.instances).length} · {t('noRound')} {s.coverage.instancesWithoutCurrentRound}
        {' · '}{t('notIn')} {s.coverage.attemptsWithoutStartTime} · {t('sharedExec')} {s.shared}</p>
    </div></details>
  </Panel>
}

function Insights({ result, summary: s, selection, select, navigate, onFailure, names }: Props & {
  summary: Snapshot; names: Map<string, string>
}) {
  const [metric, setMetric] = useState<Metric>('all')
  const [bySop, setBySop] = useState(false)
  const [group, setGroup] = useState<string>()
  const [page, setPage] = useState(1)
  const [rank, setRank] = useState(1)
  const details = React.useRef<HTMLDivElement>(null)
  const [probe, setProbe] = useState<{ id: string; projectId: string }>()
  const reset = (key: string | undefined, value: Metric) => { setGroup(key); setMetric(value); setPage(1); setProbe(undefined) }
  const parameters = { days: selection.days, selection: selection.selection, previous: selection.previous }
  const initial = !group && metric === 'all' && page === 1
  const response = useReport(initial ? null : { ...parameters, section: 'runs', page, group, metric }, onFailure)
  const rows = initial ? result.page : response?.page
  const diagnosis = useReport(probe ? { projectId: probe.projectId, instanceId: probe.id, section: 'diagnosis' } : null, onFailure)?.diagnosis
  const groups = [...(bySop ? s.templates : s.projects)].sort((a, b) => b.blocked - a.blocked || b.active - a.active || b.instances - a.instances)
  const max = Math.max(1, ...groups.map(g => g.active))
  const label = (key: string) => names.get(key) ?? sop(key)
  const selected = groups.find(item => item.key === group)
  const showDetails = () => {
    details.current?.scrollIntoView({ block: 'start' })
    details.current?.focus({ preventScroll: true })
  }
  const metrics = [
    [Folders, 'projectCount', s.projects.length, t('withRuns', { count: s.projects.filter(p => p.instances).length }), 'all'],
    [GitBranch, 'instanceCount', s.instances, t('finishNote', { done: s.completed, cancel: s.cancelled }), 'all'],
    [Activity, 'liveCount', s.active, t('liveNote', { count: s.running }), 'active'],
    [CirclePause, 'stallCount', s.blocked, t('workNote', { count: s.work }), 'blocked'],
    [Hand, 'humanCount', s.human, t('handNote'), 'human']
  ] as const
  const side = <Panel title={t('runChart')} icon={ChartColumn} styleName="lf-distribution" tools={<div className="lf-segments">
    {(['byProj', 'bySop'] as const).map((k, i) => <Button variant="ghost" size="sm" aria-pressed={Boolean(i) === bySop}
      key={k} onClick={() => { setBySop(!!i); setRank(1); reset(undefined, 'all') }}>{t(k)}</Button>)}</div>}>
    <div className="lf-legend">{(['stalledWork', 'stalledOther', 'clearRun'] as const).map((k, i) =>
      <span key={k}><i className={'lf-color' + i} />{t(k)}</span>)}</div>
    {groups.slice((rank - 1) * 5, rank * 5).map(g => <Button key={g.key} variant="ghost" className="lf-rank"
      aria-pressed={group === g.key} onClick={() => reset(g.key === group ? undefined : g.key, g.key === group ? 'all' : g.blocked ? 'blocked' : g.active ? 'active' : 'all')}>
      <span><b title={label(g.key)}>{label(g.key)}</b><em>{g.active ? `${t('stallCount')} ${g.blocked} / ${g.active}` : g.instances ? `${t('liveCount')} 0` : t('noRun')}</em></span>
      <span className="lf-track">{[g.work, g.other, g.active - g.blocked].map((v, i) => <i key={i} className={'lf-color'+i} style={{ width: v * 100 / max + '%' }}/>)}</span>
    </Button>)}
    {selected && <div className="lf-callout lf-line">
      <b>{label(selected.key)} · {rows ? rows.total : '…'}</b>
      <Button size="sm" variant="outline" onClick={showDetails}>{t('focusRun')}<ChevronDown /></Button>
    </div>}
    {groups.length <= 3 && rows && rows.total > 0 && <div className="lf-spotlight">
      <div className="lf-line"><b>{t('focusRun')} · {rows.total}</b>
        <Button variant="ghost" size="sm" onClick={showDetails}>{t('showData')}<ChevronDown /></Button></div>
      {rows.items.slice(0, 3).map(row => <div key={row.id}>
        <p>{row.title}</p>
        <div className="lf-line">
          <span className={row.blocked ? 'lf-warning' : 'lf-tag'}>{row.blocked ? t(row.work ? 'stalledWork' : 'stalledOther') : stateLabel(row.state)}</span>
          <Button size="sm" variant="outline" onClick={() => void navigate(row.id, row.projectId)}>{t('goPipeline')}<ArrowUpRight /></Button>
        </div>
      </div>)}
    </div>}
    <div className="lf-line"><span>{t('stalledHint')}</span><Pager total={groups.length} size={5} page={rank} select={setRank}/></div>
  </Panel>
  return <>
    <Panel title={t('liveScope')} icon={ChartNoAxesCombined} tools={<span>{t('statusOnly')} · {dateTime(s.snapshotAt)}</span>}>
      <div className="lf-metrics">{metrics.map(([Icon, title, value, note, key]) =>
        <Button key={title} variant="ghost" onClick={() => { reset(undefined, key); showDetails() }} aria-pressed={key === metric && key !== 'all' && !group}>
          <span className="lf-caption"><Icon/>{t(title)}</span><strong>{number(value)}</strong><span>{note}</span>
        </Button>)}</div>
    </Panel>
    <PackageReport selection={selection} summary={s} side={side} onFailure={onFailure} />
    <div tabIndex={-1} ref={details} className="lf-focus">
    <Panel title={t('focusRun')} icon={Waypoints} tools={<div className="lf-line">
      {group && <Button variant="outline" size="sm" onClick={() => reset(undefined, 'all')}>{t('allGroups')}</Button>}
      <Select value={metric} onValueChange={v => reset(group, v as Metric)}>
        <SelectTrigger size="sm" aria-label={t('metricLabel')}><SelectValue /></SelectTrigger>
        <SelectContent>{Object.entries(metricLabels).map(([k, v]) => <SelectItem key={k} value={k}>{t(v)}</SelectItem>)}</SelectContent>
      </Select>
    </div>}>
      {group && <div className="lf-line lf-selected"><b>{label(group)}</b>{names.has(group) && <Button size="sm" variant="outline"
        onClick={() => void select({ projectId: group, tab: 'overview', page: 1, filter: 'all', preflightSop: undefined, bindingId: undefined })}>{t('goRun')}<ArrowUpRight /></Button>}</div>}
      {!rows ? <p className="lf-empty">{t('loading')}</p> : !rows.total ? <p className="lf-empty">{t('emptyGroup')}</p> :
        rows.items.map(row => <div className="lf-run" key={row.id}>
          <div className="lf-line"><div><b>{row.title}</b><p>{names.get(row.projectId)} · {sop(row.template)}</p></div>
            <div className="lf-line">
              <span className={row.blocked ? 'lf-warning' : 'lf-tag'}>{row.blocked ? t(row.work ? 'stalledWork' : 'stalledOther') : stateLabel(row.state)}</span>
              {row.blocked && <Button variant="ghost" size="sm" aria-expanded={probe?.id === row.id}
                onClick={() => setProbe(probe?.id === row.id ? undefined : row)}>{t('probe')}<ChevronDown /></Button>}
              <Button variant="outline" size="sm" onClick={() => void navigate(row.id, row.projectId)}>{t('goPipeline')}<ArrowUpRight /></Button>
            </div>
          </div>
          {probe?.id === row.id && <div className="lf-callout" role="status">{!diagnosis ? t('loading') : diagnosis.status !== 'ready' ? t('detailFail') :
            !diagnosis.value.length ? t('noBlocked') : diagnosis.value.map((node, i) => <b key={i}>{node.title} · {t(node.failed ? 'failed' : 'blocked')}</b>)}</div>}
        </div>)}
      {rows && <Pager {...rows} select={value => { setPage(value); setProbe(undefined) }}/>}
    </Panel>
    </div>
    <History summary={s} names={names}/>
  </>
}

export function portfolioProjects(projects: DashboardData['projects']) {
  const seen = new Map<string, number>()
  return projects.filter(p => !p.archived).map(p => {
    const occurrence = (seen.get(p.name) ?? 0) + 1
    seen.set(p.name, occurrence)
    return occurrence > 1 ? { ...p, name: p.name + ' · ' + occurrence } : p
  })
}

export function Portfolio({ projects, ...props }: Props & { projects: DashboardData['projects'] }) {
  const summary = props.result.portfolio
  if (!projects.length) return <p className="lf-empty">{t('noProjects')}</p>
  return <div className="lf-report">
    {summary
      ? <Insights {...props} summary={summary} names={new Map(projects.map(p => [p.projectId, p.name]))} />
      : <PortfolioScope projects={projects} selected={[]} select={props.select} />}
  </div>
}
