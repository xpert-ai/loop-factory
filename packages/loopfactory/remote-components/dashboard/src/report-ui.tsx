import React, { useEffect, useState } from 'react'
import { Button } from '@xpert-ai/plugin-shadcn-ui'
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react'
import type { DashboardData, DashboardQuery } from '../../../src/dashboard'
import { data } from './bridge'
import { i18n } from './i18n'

export type Snapshot = NonNullable<DashboardData['portfolio']>
export const t = i18n.t.bind(i18n)
export const number = (v: number | null | undefined) => v == null ? '—' : v.toLocaleString()
export const pct = (v: number | null) => v == null ? '—' : (v * 100).toFixed(1).replace(/\.0$/, '') + '%'
export const duration = (n: number | null) => n == null ? '—' : n < 60000 ? `${(n / 1000).toFixed(1)} s` :
  n < 3600000 ? `${Math.floor(n / 60000)} min ${Math.floor(n / 1000) % 60} s` : `${(n / 3600000).toFixed(1)} h`
export const dateTime = (s: string) => new Date(s).toLocaleString(undefined, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })

// A denied detail request invalidates the parent report. A late response never replaces a new selection.
export function useReport(parameters: DashboardQuery | null, onFailure: () => void) {
  const key = JSON.stringify(parameters)
  const [response, setResponse] = useState<{ key: string; meta: DashboardData }>()
  useEffect(() => {
    let alive = true
    if (parameters) void data({ parameters }).then(value => {
      const { meta } = value as { meta: DashboardData }
      if (alive) setResponse({ key, meta })
    }).catch(() => { if (alive) onFailure() })
    return () => { alive = false }
  }, [key, onFailure])
  return response?.key === key ? response.meta : undefined
}

export function Panel({ icon: Icon, title, tools, children, styleName = '' }:
  { icon: LucideIcon; title: string; tools?: React.ReactNode; children: React.ReactNode; styleName?: string }) {
  return <section className={'lf-panel ' + styleName}>
    <header><h3><Icon aria-hidden />{title}</h3>{tools}</header>
    <div className="lf-body">{children}</div>
  </section>
}

export function Pager({ page, total, size, select }:
  { page: number; total: number; size: number; select: (page: number) => void }) {
  const pages = Math.ceil(total / size)
  if (pages <= 1) return null
  return <div className="lf-pager">
    <Button variant="ghost" size="icon" disabled={page <= 1} aria-label={t('previousRows')} onClick={() => select(page - 1)}><ChevronLeft /></Button>
    {page} / {pages}
    <Button variant="ghost" size="icon" disabled={page >= pages} aria-label={t('nextRows')} onClick={() => select(page + 1)}><ChevronRight /></Button>
  </div>
}
