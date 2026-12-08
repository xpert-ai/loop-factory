import React, { useEffect, useRef, useState } from 'react'
import { init, use } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { Button } from '@xpert-ai/plugin-shadcn-ui'
import { i18n, stateLabel } from './i18n'
use([BarChart, AriaComponent, GridComponent, TooltipComponent, SVGRenderer])
export function StateChart({ counts, title, empty, themeKey, onSelect }: {
  counts: Record<string, number>; title: string; empty: string; themeKey: unknown; onSelect?: (key: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState(false)
  const rows = Object.entries(counts)
  const total = rows.reduce((sum, [, n]) => sum + n, 0)
  useEffect(() => {
    if (!container.current || !total) return
    const chart = init(container.current, undefined, { renderer: 'svg' })
    const css = getComputedStyle(document.documentElement)
    const color = (key: string) => css.getPropertyValue(key).trim()
    chart.setOption({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      aria: { enabled: true, description: `${title}: ${rows.map(([key, n]) => `${stateLabel(key)} ${i18n.number(n)}`).join(', ')}` },
      grid: { top: 8, left: 4, right: 32, bottom: 8, containLabel: true },
      textStyle: { fontFamily: css.fontFamily, color: color('--foreground') },
      tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
      xAxis: { type: 'value', minInterval: 1, axisLabel: { color: color('--muted-foreground') }, splitLine: { lineStyle: { color: color('--border') } } },
      yAxis: { type: 'category', inverse: true, data: rows.map(([key]) => stateLabel(key)),
        axisLabel: { color: color('--foreground') }, axisTick: { show: false }, axisLine: { show: false } },
      series: [{ type: 'bar', barMaxWidth: 20, label: { show: true, position: 'right', color: color('--foreground') },
        data: rows.map(([key, value]) => ({ value, itemStyle: { color: color(key === 'failed' ? '--destructive' : key === 'blocked' || key === 'waiting' ? '--warning' : '--primary') } })) }]
    })
    if (onSelect) chart.on('click', event => { if (typeof event.dataIndex === 'number') onSelect(rows[event.dataIndex][0]) })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(container.current)
    return () => { resize.disconnect(); chart.dispose() }
  }, [JSON.stringify(counts), title, themeKey, onSelect])
  return <section className="min-w-0" aria-label={title}>
    <h2 className="text-base font-medium">{title}</h2>
    {total ? <div className="chart" ref={container} /> : <p className="py-12 text-sm text-muted-foreground">{empty}</p>}
    <Button size="sm" variant="ghost" aria-expanded={values} onClick={() => setValues(!values)}>{i18n.t(values ? 'closeValues' : 'showValues')}</Button>
    {values && <table className="w-full text-sm"><caption className="sr-only">{title}</caption><thead><tr><th className="text-left">{i18n.t('state')}</th><th>{i18n.t('count')}</th></tr></thead>
      <tbody>{rows.map(([key, n]) => <tr key={key}><td>{onSelect ? <Button variant="link" size="sm" onClick={() => onSelect(key)}>{stateLabel(key)}</Button> : stateLabel(key)}</td><td className="text-center tabular-nums">{i18n.number(n)}</td></tr>)}</tbody></table>}
  </section>
}
