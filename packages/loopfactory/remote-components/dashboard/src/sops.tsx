import React, { useState } from 'react'
import { Badge, Button, Card, Collapsible, CollapsibleContent, CollapsibleTrigger, InputGroup, InputGroupAddon, InputGroupInput } from '@xpert-ai/plugin-shadcn-ui'
import { Box, Bug, ChevronDown, ClipboardCheck, CodeXml, FileCheck2, GitPullRequest, Globe,
  LoaderCircle, PackageCheck, Rocket, Search, ShieldCheck, Workflow, type LucideIcon } from 'lucide-react'
import type { DashboardData } from '../../../src/dashboard'
import type { Selection } from './navigation'
import { i18n, sopLabel, type MessageKey } from './i18n'
import { creationScenarios, projectType } from '../../../src/project-creation'
import { command } from './bridge'
import { SetupPanel } from './setup'

const scenarios: Record<string, [LucideIcon, MessageKey]> = {
  'loopfactory.review-pr@1': [ShieldCheck, 'reviewPrSummary'],
  'loopfactory.review-local@1': [ClipboardCheck, 'reviewLocalSummary'],
  'loopfactory.delivery@1': [Box, 'deliverySummary'],
  'loopfactory.coding-project@1': [CodeXml, 'codingSummary'],
  'loopfactory.feature-pr@1': [GitPullRequest, 'featureSummary'],
  'loopfactory.bugfix@1': [Bug, 'bugfixSummary'],
  'loopfactory.design@1': [FileCheck2, 'designSummary'],
  'loopfactory.frontend@1': [Globe, 'frontendSummary'],
  'loopfactory.release@1': [Rocket, 'releaseSummary'],
  'loopfactory.package-local@1': [PackageCheck, 'packageSummary']
}

export function Sops({ catalog, selection, select, report, checking, onError }: {
  catalog?: DashboardData['catalog']; selection: Selection; select: (update: Partial<Selection>) => void
  report: DashboardData['preflight']; checking: boolean; onError: () => void
}) {
  const [failed, setFailed] = useState('')
  const [opening, setOpening] = useState(false)
  async function create(sopKey: string) {
    setFailed('')
    setOpening(true)
    try { await command('project.create.open', { ...projectType, sopKey }) }
    catch { setFailed(sopKey) }
    finally { setOpening(false) }
  }
  const [search, setSearch] = useState('')
  if (catalog?.status === 'unavailable') return <p role="alert">{i18n.t('catalogUnavailable')}</p>
  const sops = catalog?.value.sops
  // Only public, built-in descriptions are known while waiting for the scoped project catalog.
  const groups = sops ? [
    { visible: true, items: sops.filter(sop => sop.availability === 'in-project-catalog') },
    { visible: false, items: sops.filter(sop => sop.availability !== 'in-project-catalog') }
  ] : [{ visible: null, items: Object.keys(scenarios).map(key => ({ key, templates: [] })) }]
  const term = search.normalize('NFKC').trim().toLowerCase()
  const matches = groups.map(group => ({ ...group, items: group.items.filter(sop =>
    [sopLabel(sop.key), ...sop.templates.map(item => item.templateRef)]
      .some(value => value.normalize('NFKC').toLowerCase().includes(term))) }))
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {!selection.projectId ? <span className="font-medium">{i18n.t('sops')}</span> : sops ? <span className="text-sm font-medium">{i18n.t('catalogCount', { count: groups[0].items.length, total: sops.length })}</span>
        : <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />{i18n.t('catalogLoading')}
        </p>}
      <InputGroup className="max-w-full w-56">
        <InputGroupAddon><Search aria-hidden /></InputGroupAddon>
        <InputGroupInput type="search" placeholder={i18n.t(sops ? 'searchSop' : 'searchBuiltIn')} aria-label={i18n.t('searchSop')}
          value={search} onChange={event => setSearch(event.target.value)} />
      </InputGroup>
    </div>
    {matches.every(group => !group.items.length) && <p role="status" className="py-8 text-center text-sm text-muted-foreground">{i18n.t('noSop')}</p>}
    {matches.map(({ visible, items }) => items.length > 0 && <section key={String(visible)} className="space-y-2">
      <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className={`size-2 rounded-full ${visible ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
        {i18n.t(visible === null ? 'builtInSops' : visible ? 'available' : 'notAvailable')}<Badge variant="secondary">{i18n.number(items.length)}</Badge>
      </h2>
      <Card className="gap-0 divide-y py-0">
        {items.map(sop => {
          const expanded = visible !== null && selection.preflightSop === sop.key
          const [Icon, description] = scenarios[sop.key] ?? [Workflow]
          return <article key={sop.key} className={`space-y-3 p-3 ${expanded ? 'bg-primary/5' : ''}`}>
            <Collapsible className="group space-y-2">
              <div className="sop-row grid items-center gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${visible !== false ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  <Icon aria-hidden className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold wrap-anywhere">{sopLabel(sop.key)}</h3>
                  {description && <p className="mt-1 text-xs text-muted-foreground">{i18n.t(description)}</p>}
                </div>
                <div className="sop-actions flex flex-wrap items-center gap-2">
                  {creationScenarios.some(item => item.sopKey === sop.key) &&
                    <Button size="sm" variant="outline" disabled={opening} onClick={() => void create(sop.key)}>{i18n.t('useSop')}</Button>}
                  {sop.templates.length > 0 && <CollapsibleTrigger asChild>
                    <Button size="sm" variant="ghost" className="px-1 text-xs text-muted-foreground">
                      {i18n.t('templateCount', { count: sop.templates.length })}<ChevronDown aria-hidden className="size-3 group-data-[state=open]:rotate-180" />
                    </Button>
                  </CollapsibleTrigger>}
                  {visible !== null && <Button variant={expanded ? 'secondary' : 'outline'} size="sm" aria-expanded={expanded}
                    onClick={() => select({ preflightSop: expanded ? undefined : sop.key, bindingId: undefined })}>
                    {expanded ? i18n.t('collapse') : i18n.t('checkSetup')}
                  </Button>}
                </div>
              </div>
              <CollapsibleContent className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {sop.templates.map(t => <div className="wrap-anywhere" key={t.contributionKey + t.templateRef}>{t.templateRef}</div>)}
              </CollapsibleContent>
            </Collapsible>
            {failed === sop.key && <p role="alert" className="text-sm text-destructive">{i18n.t('createUnavailable')}</p>}
            {expanded && (checking ? <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />{i18n.t('checkingSetup')}
            </p> : <SetupPanel report={report} bindingId={selection.bindingId} onBinding={bindingId => select({ bindingId })} onError={onError} />)}
          </article>
        })}
      </Card>
    </section>)}
    <p className="text-xs text-muted-foreground">{i18n.t('discoveryOnly')} {i18n.t('missingCatalog')}</p>
  </>
}
