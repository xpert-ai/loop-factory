import React, { useState } from 'react'
import { Button, Card } from '@xpert-ai/plugin-shadcn-ui'
import { ChevronDown } from 'lucide-react'
import { i18n, stateLabel } from './i18n'

const tones: Record<string, string> = {
  completed: 'text-primary', succeeded: 'text-primary', failed: 'text-destructive',
  blocked: 'text-destructive', running: 'text-foreground', queued: 'text-muted-foreground/60',
  waiting: 'text-foreground/70', cancelled: 'text-muted-foreground', unknown: 'text-muted-foreground/40'
}

export function StateChart<T extends string>({ title, counts, empty, onSelect }: {
  title: string; counts: Record<T, number>; empty: string; onSelect?: (state: NoInfer<T>) => void
}) {
  const [all, setAll] = useState(false)
  const states = (Object.keys(counts) as T[]).map(state => ({ state, count: counts[state] }))
  const positive = states.filter(row => row.count > 0)
  const total = positive.reduce((sum, row) => sum + row.count, 0)
  return <Card size="sm" className="min-w-0 gap-2 px-4">
    <div className="flex items-center justify-between gap-1">
      <h2 className="font-semibold">{title}</h2>
      {total > 0 && positive.length < states.length && <Button variant="ghost" size="sm" className="h-6 px-1 text-xs text-muted-foreground"
        aria-expanded={all} onClick={() => setAll(!all)}>
        {i18n.t(all ? 'collapse' : 'allStates')}<ChevronDown aria-hidden className={all ? 'size-3 rotate-180' : 'size-3'} />
      </Button>}
    </div>
    {total === 0 ? <p className="my-auto py-5 text-muted-foreground">{empty}</p> :
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="relative grid size-20 shrink-0 place-content-center text-center">
          <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 size-full -rotate-90 fill-none stroke-current">
            {positive.map(({ state, count }, index) => {
              const start = positive.slice(0, index).reduce((sum, item) => sum + item.count, 0)
              const width = count / total * 100
              const gap = positive.length > 1 ? Math.min(1.1, width / 4) : 0
              return <circle key={state} className={tones[state]} cx="20" cy="20" r="17" pathLength="100" strokeWidth="4"
                strokeDasharray={positive.length > 1 ? `${width - gap} 100` : undefined} strokeDashoffset={-start / total * 100} />
            })}
          </svg>
          <span className="text-lg font-semibold tabular-nums">{i18n.number(total)}</span>
          <span className="text-xs text-muted-foreground">{i18n.t('total')}</span>
        </div>
        <ul className="min-w-0 grow basis-32 space-y-1">
          {(all ? states : positive).map(({ state, count }) => {
            const label = <><span className={`size-2 shrink-0 rounded-full bg-current ${tones[state]}`} aria-hidden />
              <span className="mr-auto">{stateLabel(state)}</span>
              <strong className="tabular-nums font-semibold">{i18n.number(count)}</strong>
              <span className="min-w-12 text-right text-xs text-muted-foreground tabular-nums">
                {i18n.number(count / total, { style: 'percent', maximumFractionDigits: 1 })}
              </span></>
            return <li key={state}>{onSelect && count ? <Button variant="ghost" size="sm"
              className="w-full px-1 font-normal" onClick={() => onSelect(state)}>{label}</Button>
              : <div className="flex items-center gap-2 px-1 py-1 text-sm">{label}</div>}</li>
          })}
        </ul>
      </div>}
  </Card>
}
