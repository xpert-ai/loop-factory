import React from 'react'
import { Button, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@xpert-ai/plugin-shadcn-ui'
import { WORKBENCH_EXTENSION_VIEW_TARGET, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import type { DashboardData } from '../../../src/dashboard'
import { command } from './bridge'
import { i18n, type MessageKey } from './i18n'

export function SetupPanel({ report, bindingId, onBinding, onError }: {
  report: DashboardData['preflight']; bindingId?: string; onBinding: (id: string) => void; onError: () => void
}) {
  if (!report) return null
  if (report.status !== 'ready') return <p role="alert">{i18n.t('setupUnavailable')}</p>
  const setup = report.value
  return <section className="border rounded-md p-3 space-y-3" aria-label={i18n.t('checkSetup')}>
    <p className="font-medium">{i18n.t(setup.state === 'blocked' ? 'setupBlocked' : 'setupPartial')}</p>
    {setup.bindings.length > 1 && <Select value={bindingId ?? ''} onValueChange={onBinding}>
      <SelectTrigger aria-label={i18n.t('selectBinding')}><SelectValue placeholder={i18n.t('selectBinding')} /></SelectTrigger>
      <SelectContent>{setup.bindings.map(binding => <SelectItem key={binding.id} value={binding.id}>
        {binding.templateRef} · {binding.id.slice(0, 8)}
      </SelectItem>)}</SelectContent>
    </Select>}
    <ul className="space-y-2 text-sm">{setup.checks.map(check => <li key={check.key} className="flex gap-2 items-start">
      <Badge variant="secondary">{i18n.t(check.state === 'passed' ? 'setupPassed' : check.state === 'blocked' ? 'blocked' : 'setupUnknown')}</Badge>
      <span>{i18n.t(check.code as MessageKey)}</span>
    </li>)}</ul>
    {setup.sources.filter(source => source.management).map(source => <Button key={source.id} variant="outline" size="sm"
      onClick={() => { const entry = source.management!; void command(WORKBENCH_NAVIGATION_OPEN_COMMAND, {
        target: WORKBENCH_EXTENSION_VIEW_TARGET, viewKey: entry.viewKey, selectionId: entry.selectionId
      }).catch(onError) }}>
      {i18n.t('openAccounts')} · {i18n.label(source.label)}
    </Button>)}
  </section>
}
