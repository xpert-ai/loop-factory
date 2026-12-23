import React, { useState } from 'react'
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@xpert-ai/plugin-shadcn-ui'
import { ArrowRight, ChartSpline, Funnel, Archive, Timer, GitPullRequest } from 'lucide-react'
import type { DashboardData } from '../../../src/dashboard'
import { type MessageKey } from './i18n'
import { Panel, t, pct, duration, useReport, type Snapshot } from './report-ui'
import type { Selection } from './navigation'

type Delivery = Extract<DashboardData['delivery'], { status: 'ready' }>['value']
const labels = ['startedCases', 'candidates', 'verifiedStep', 'reviewStep', 'sealedStep'] as const
const gaps = { processing: 'gapProcess', rework: 'gapRework', ended: 'gapEnded', cancelled: 'cancelled', unknown: 'gapUnknown' } as const
const gapText = (s: Delivery['stages'][number]) => Object.entries(s.counts)
  .filter(([, count]) => count > 0).map(([k, count]) => `${t(gaps[k as keyof typeof gaps])} ${count}`).join(' · ')

function FunnelChart({ report }: { report: Delivery }) {
  const [step, setStep] = useState(false)
  const [index, setIndex] = useState(4)
  const [hover, setHover] = useState<number>()
  const { stages } = report
  const started = stages[0].reached
  const rate = (i: number, conversion: boolean) => {
    const base = conversion && i > 0 ? stages[i - 1].reached : started
    return base ? stages[i].reached / base : null
  }
  const selected = stages[index]
  return <>
    <div className="lf-line">
      <div><span className="lf-muted">{t('sealedStep')}</span>
        <div className="lf-number">{stages[4].reached} <small>{pct(rate(4, false))}</small>
          <em>{t('startedCases')} {started}</em></div></div>
      <div className="lf-segments">{(['reachedPart', 'stepPart'] as const).map((k, i) =>
        <Button key={k} variant="ghost" size="sm" aria-pressed={step === Boolean(i)} onClick={() => setStep(!!i)}>{t(k)}</Button>)}</div>
    </div>
    <div className="lf-legend"><span><i />{t(step ? 'stepPart' : 'reachedPart')}</span><span><i className="lf-hatch" />{t('notYet')}</span></div>
    <div className="lf-funnel">
      {[0, 25, 50, 75, 100].map(v => <div key={v} className="lf-gridline" style={{ bottom: v + '%' }}><span>{v}%</span></div>)}
      {stages.map(({ reached }, i) => {
        const height = (rate(i, step) ?? 0) * 100
        const before = step ? (rate(i, step) === null ? 0 : 100) : (rate(Math.max(0, i - 1), false) ?? 0) * 100
        return <Button key={i} variant="ghost" className="lf-column" onFocus={() => setIndex(i)}
          onClick={() => setIndex(i)} onMouseEnter={() => { setIndex(i); setHover(i) }} onMouseLeave={() => setHover(undefined)} aria-pressed={index === i}>
          <b>{pct(rate(i, step))}</b>
          <span className="lf-hatch lf-loss" style={{ height: before - height + '%', bottom: height + '%' }} />
          <span className="lf-bar" style={{ height: height + '%' }} />
          {!step && i > 0 && <span className="lf-rate" style={{ bottom: before + '%' }}><ArrowRight />{pct(rate(i, true))}</span>}
          {hover === i && <span className={'lf-tip ' + (i > 2 ? 'lf-tip-before' : '')}>
            <span>{t(labels[i])} <strong>{reached}</strong></span>
            <span>{t('reachedPart')} <strong>{pct(rate(i, false))}</strong></span>
            <span>{t('stepPart')} <strong>{pct(rate(i, true))}</strong></span>
            <span>{t('notYet')} <strong>{stages[i].gap}</strong></span>
          </span>}
          <span className="lf-stage">{t(labels[i])}<strong>{reached}</strong></span>
        </Button>
      })}
    </div>
    <div className="lf-callout" aria-live="polite"><b>{t(labels[index])} · {selected.reached}</b>
      <span>{t('notYet')} {selected.gap}</span><span>{gapText(selected)}</span></div>
    <details><summary>{t('showData')}</summary><div className="lf-scroll"><table>
      <thead><tr><th>{t('stepData')}</th><th>{t('reachedPart')}</th><th>{t('stepPart')}</th><th>{t('notYet')}</th></tr></thead>
      <tbody>{stages.map((s, i) => <tr key={i}><td>{t(labels[i])} · {s.reached}</td><td>{pct(rate(i, false))}</td>
        <td>{pct(rate(i, true))}</td><td>{gapText(s) || '—'}</td></tr>)}</tbody>
    </table></div></details>
  </>
}

function Trend({ report, window }: { report: Delivery; window: Snapshot['window'] }) {
  const [focus, setFocus] = useState<number>()
  const dates = new Map(report.days.map(day => [day.day, day]))
  const first = Date.parse(window.from.slice(0, 10)), last = Date.parse(window.to) - 1
  let started = 0, sealed = 0
  const points = Array.from({ length: Math.floor((last - first) / 86400000) + 1 }, (_, i) => {
    const day = new Date(first + i * 86400000).toISOString().slice(0, 10)
    const item = dates.get(day)
    started += item?.started ?? 0
    sealed += item?.sealed ?? 0
    return { day, started, sealed }
  })
  const x = (i: number) => 1000 * i / Math.max(1, points.length - 1)
  const y = (n: number) => 150 - 138 * n / Math.max(started, 1)
  const path = (key: 'started' | 'sealed') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[key])}`).join(' ')
  const index = focus ?? points.length - 1, item = points[index]
  return <div className="lf-trend">
    <div className="lf-line"><span>{t('utcDays')}</span><span className="lf-legend"><span><i />{t('startedCases')} {item.started}</span>
      <span><i className="lf-teal" />{t('sealedStep')} {item.sealed}</span></span></div>
    <svg viewBox="0 0 1000 160" preserveAspectRatio="none" role="img" aria-label={t('casesOverTime')}
      onMouseLeave={() => setFocus(undefined)} onMouseMove={e => {
        const rect = e.currentTarget.getBoundingClientRect()
        setFocus(Math.max(0, Math.min(points.length - 1, Math.round((e.clientX - rect.left) / rect.width * (points.length - 1)))))
      }}>
      <defs><linearGradient id="lf-area" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#9881f1" stopOpacity=".24"/><stop offset="1" stopColor="#9881f1" stopOpacity=".02"/></linearGradient></defs>
      {[12,58,104,150].map(v => <path key={v} d={`M0,${v} H1000`} stroke="currentColor" strokeOpacity=".12" strokeDasharray="4 4" />)}
      <path d={path('started') + ' L1000,150 H0 Z'} fill="url(#lf-area)" />
      <path d={path('started')} stroke="#9782eb" fill="none" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      <path d={path('sealed')} stroke="#43baa0" fill="none" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      {focus !== undefined && <path d={`M${x(index)},0 V150`} stroke="currentColor" strokeDasharray="3 3" />}
    </svg>
    <div className="lf-line"><span>{points[0].day}</span><b>{focus !== undefined && item.day}</b><span>{points.at(-1)?.day}</span></div>
    <details><summary>{t('showData')}</summary><table>
      <thead><tr><th>{t('deliveredDate')}</th><th>{t('startedCases')}</th><th>{t('sealedStep')}</th></tr></thead>
      <tbody>{points.map(p => <tr key={p.day}><td>{p.day}</td><td>{p.started}</td><td>{p.sealed}</td></tr>)}</tbody>
    </table></details>
  </div>
}

export function PackageReport({ selection, summary, onFailure, side }: {
  selection: Selection; summary: Snapshot; onFailure: () => void; side: React.ReactNode
}) {
  const versions = summary.templates.filter(item => item.key.startsWith('loopfactory.package-local@'))
    .map(item => item.key.split('@')[1]).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  const [version, setVersion] = useState(versions[0])
  const [verifyZip, setVerifyZip] = useState(false)
  const section = useReport(version ? { selection: selection.selection, section: 'delivery', version, verifyZip,
    previous: selection.previous, days: selection.days } : null, onFailure)?.delivery
  if (!version) return <>{side}</>
  const result = section?.status === 'ready' ? section.value : null
  const valid = result && result.stages[0].reached > 0
  const hint: MessageKey = !section ? 'loading' : !result ? 'reportFail' : result.tooLarge ? 'smaller' : 'noCohort'
  return <>
    <div className="lf-split">
      <Panel title={t('localPath')} icon={Funnel} tools={<div className="lf-line"><span>{t('cohort')}</span>
        <Select value={version} onValueChange={v => { setVerifyZip(false); setVersion(v) }}><SelectTrigger size="sm" aria-label={t('chooseVersion')}><SelectValue/></SelectTrigger>
          <SelectContent>{versions.map(v => <SelectItem key={v} value={v}>v{v}</SelectItem>)}</SelectContent></Select></div>}>
        {valid ? <FunnelChart key={version} report={result} /> : <p role="status" className="lf-empty">{t(hint)}</p>}
        {result && <div className="lf-notes">
          {!!result.incomplete && <span>{t('unknownEvidence')} {result.incomplete} · </span>}
          {!!result.missing && <span>{t('missingStart')} {result.missing} · </span>}{t('approvalTip')}
        </div>}
      </Panel>
      {side}
    </div>
    {valid && <Panel title={t('casesOverTime')} icon={ChartSpline} tools={<span>{t('receiptNote')}</span>}>
      <div className="lf-metrics lf-three">
        <div><label><Archive />{t(verifyZip ? 'zipLabel' : 'zipReady')}</label>
          <div className="lf-zip"><strong>{result.zipExpected ? `${verifyZip ? result.zipVerified : result.zipReady} / ${result.zipExpected}` : '—'}</strong>
            {result.zipExpected > 0 && !verifyZip && <Button variant="outline" size="sm" onClick={() => setVerifyZip(true)}>{t('checkZip')}</Button>}
          </div>
          <span>{t('zipNote')}{!!result.formatUnknown && ` · ${t('unknownFormat')} ${result.formatUnknown}`}</span></div>
        <div><label><GitPullRequest />{t('revisedCases')}</label><strong>{result.revised}</strong>
          <span>{t('roundsPlus', { count: result.extraRounds })} · {t('gapRework')} {result.waiting}</span></div>
        <div><label><Timer />{t('estimated')}</label><strong>{duration(result.median)}</strong>
          <span>{t('fileSamples', { count: result.timeSamples })} · {t('estimateTip')}</span>
          {result.oldestOpen !== null && <span>{t('oldestOpen')} {duration(result.oldestOpen)}</span>}</div>
      </div>
      <Trend key={version} report={result} window={summary.window} />
    </Panel>}
  </>
}
