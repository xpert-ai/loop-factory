import React from 'react'
import {
  Badge, Bot, Button, Check, ChevronDown, ChevronRight, Command, CommandEmpty, CommandInput, CommandItem,
  CommandList, Info, Input, Label, Popover, PopoverContent, PopoverTrigger
} from '@xpert-ai/plugin-shadcn-ui'
import type { AccountData } from './data'
import { i18n, stateLabel } from './i18n'

type Source = AccountData['items'][number]
type Account = AccountData['meta']['accounts'][number]

type Tool = AccountData['meta']['tools'][number]
type Option = { value: string; label: string; tool?: Tool; extension?: boolean }

function AgentIcon({ tool }: { tool?: Tool }) {
  return tool?.iconDataUrl
    ? <img className="agent-mark size-6 shrink-0 rounded-sm object-contain p-0.5" alt="" src={tool.iconDataUrl} />
    : <Bot className="size-5" aria-hidden="true" />
}

function ChoiceMenu({ options, current, label, busy, onSelect }: {
  options: Option[]; current?: string; label: string; busy: boolean; onSelect: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const active = options.find(option => option.value === current)
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="outline" className="h-auto min-w-0 max-w-full justify-start gap-2 py-2" disabled={busy}>
        {(active?.tool || active?.extension) && <span aria-hidden="true"><AgentIcon tool={active.tool} /></span>}
        <span className="truncate">{active?.label ?? label}</span>
        <ChevronDown aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] overflow-y-auto p-0" style={{ maxHeight: 'var(--radix-popover-content-available-height)' }}>
      <Command label={label}>
        <CommandInput placeholder={label} />
        <CommandList>
          <CommandEmpty>{i18n.t('noMatches')}</CommandEmpty>
          {/* cmdk keeps data-selected="false" on every inactive option. */}
          {options.map(option => <CommandItem key={option.value} value={option.value} keywords={[option.label]}
            className="data-[selected=false]:bg-transparent"
            data-checked={option.value === current} disabled={busy} onSelect={() => {
              setOpen(false)
              if (current !== option.value) onSelect(option.value)
            }}>
            {(option.tool || option.extension) && <span aria-hidden="true"><AgentIcon tool={option.tool} /></span>}
            <span className="min-w-0 [overflow-wrap:anywhere]">{option.label}</span>
            {option.extension && <span className="ms-auto text-xs text-muted-foreground">{i18n.t('extension')}</span>}
          </CommandItem>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}

export function SourcePicker({ result, busy, onSelect }: {
  result: AccountData; busy: boolean; onSelect: (id?: string, toolId?: string) => void
}) {
  const { selected, selectedTool, tools, pageSize, total } = result.meta
  const current = selected?.descriptor
  const byId = new Map(result.items.map(item => [item.descriptor.id, item]))
  const groups = new Map<string, Source[]>()
  const agents: Option[] = []
  const assigned = new Set<string>()
  for (const tool of tools) {
    agents.push({ value: tool.id, label: tool.displayName, tool })
    groups.set(tool.id, tool.sourceIds.flatMap(id => {
      assigned.add(id)
      const item = byId.get(id)
      return item ? [item] : []
    }))
  }
  // Unbound extensions keep their own identity even if they claim an existing tool name.
  for (const item of result.items) {
    if (assigned.has(item.descriptor.id)) continue
    const value = 'extension:' + item.descriptor.id
    agents.push({ value, label: item.descriptor.agent, extension: true })
    groups.set(value, [item])
  }
  const selectedId = selectedTool?.id ?? (current && 'extension:' + current.id)
  const activeAgent = selectedId && groups.has(selectedId) ? selectedId : undefined
  const sources = activeAgent ? groups.get(activeAgent) ?? [] : []
  const paged = total > pageSize
  const selectAgent = (agent: string) => {
    if (agent !== activeAgent) onSelect(groups.get(agent)?.[0]?.descriptor.id, agents.find(item => item.value === agent)?.tool?.id)
  }
  const options = sources.map(({ descriptor }) => ({ value: descriptor.id, label: i18n.label(descriptor.label) }))
  const compact = agents.length > 4 || paged
  const [search, setSearch] = React.useState('')
  const matches = agents.filter(agent => [agent.label, agent.value].some(value =>
    value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
  const stripRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const strip = stripRef.current
    const card = strip?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!strip || !card || agents.length < 3) return

    // The list remounts after navigation. Move only its horizontal viewport, never the outer page.
    const reveal = () => {
      if (compact) {
        const top = card.getBoundingClientRect().top - strip.getBoundingClientRect().top
        if (top < 0 || top + card.offsetHeight > strip.clientHeight) strip.scrollTop += top
        return
      }
      if (strip.scrollWidth <= strip.clientWidth) return
      const bounds = strip.getBoundingClientRect()
      const item = card.getBoundingClientRect()
      if (item.left < bounds.left || item.right > bounds.right) strip.scrollLeft += item.left - bounds.left
    }
    reveal()
    const resize = new ResizeObserver(reveal)
    resize.observe(strip)
    return () => resize.disconnect()
  }, [activeAgent, agents.length, compact, search])

  return <div className="space-y-3">
    {compact && <div className="agent-switcher flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">Coding Agent</span>
      <ChoiceMenu label={i18n.t(paged ? 'searchPage' : 'searchAgents')} busy={busy}
        current={activeAgent}
        options={agents} onSelect={selectAgent} />
    </div>}
    {compact && <div className="agent-search">
      <Input type="search" aria-label={i18n.t('searchAgents')} placeholder={i18n.t('searchAgents')}
        value={search} onChange={event => setSearch(event.target.value)} />
      {!matches.length && <p className="pt-2 text-sm text-muted-foreground">{i18n.t('noMatches')}</p>}
    </div>}
    <div ref={stripRef} className={compact ? 'agent-rail min-w-0 gap-2 overflow-y-auto p-1' : 'account-sources grid gap-3'}>
      {matches.map(({ value: agent, label, tool, extension }) => {
        const items = groups.get(agent) ?? []
        const active = activeAgent === agent
        return <Button key={agent} variant="outline" aria-current={active ? 'page' : undefined} disabled={busy}
          className="account-source h-auto min-w-0 justify-start gap-3 p-3 text-left whitespace-normal"
          onClick={() => selectAgent(agent)}>
          <span aria-hidden="true" className="source-icon grid size-10 shrink-0 place-items-center rounded-md bg-muted">
            <AgentIcon tool={tool} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{label}</span>
            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
              {extension && <span>{i18n.t('extension')} · </span>}
              {!items.length ? i18n.t(tool?.profileKnown ? 'noSource' : 'unknownTool') : items.length === 1 ? <span>{i18n.label(items[0].descriptor.label)}</span> : i18n.t('sourceCount', { count: items.length })}
            </span>
          </span>
          {active && <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>}
        </Button>
      })}
    </div>
    {paged && !activeAgent && current && <span className="min-w-0 text-sm">{selectedTool?.displayName ?? current.agent} · {i18n.label(current.label)}</span>}
    {activeAgent && options.length > 1 && <div className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{i18n.t('source')}</span>
      {options.length > 3 ? <ChoiceMenu options={options} current={current?.id} label={i18n.t('searchSources')}
        busy={busy} onSelect={id => onSelect(id, selectedTool?.id)} /> : options.map(option =>
        <Button key={option.value} disabled={busy} className="h-auto max-w-full whitespace-normal py-1.5"
          variant={option.value === current?.id ? 'secondary' : 'outline'}
          aria-pressed={option.value === current?.id} onClick={() => { if (option.value !== current?.id) onSelect(option.value, selectedTool?.id) }}>
          {option.value === current?.id && <Check aria-hidden="true" />}
          {option.label}
        </Button>)}
    </div>}
  </div>
}

export function Status({ state }: { state: string }) {
  return <span className="account-state inline-flex items-center gap-1.5 text-xs font-medium" data-state={state}>
    {state === 'ready' ? <Check className="size-3.5" aria-hidden="true" /> :
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
    {stateLabel(state)}
  </span>
}

export function AccountSummary({ item, active, identity }: { item: Account; active?: boolean; identity?: string | null }) {
  const Group = active ? 'div' : 'span'
  const Name = active ? 'h3' : 'span'
  return <>
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-base font-semibold uppercase">
      {Array.from(item.label.trim())[0]}
    </span>
    <Group className="min-w-0 flex-1 space-y-1">
      <Group className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Name className="min-w-0 text-sm font-semibold">{item.label}</Name>
        {item.isDefault && <Badge className="default-account rounded-sm" variant="secondary">{i18n.t('defaultAccount')}</Badge>}
        {item.inUse && <Badge variant="outline">{i18n.t('inUse')}</Badge>}
      </Group>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-muted-foreground">
        <Status state={item.state} />
        {item.state === 'ready' && <span className="border-s ps-2">{i18n.t(item.method === 'account' ? 'native' : 'apiKey')}</span>}
        {identity && <span className="min-w-0">{identity}</span>}
      </span>
    </Group>
    {!active && <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />}
  </>
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div role="status" className="flex items-start gap-2 rounded-md bg-muted/60 p-3 text-sm">
    <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    <div className="min-w-0">{children}</div>
  </div>
}

export function AccountNameForm({ creating, label, busy, onLabel, onSave, onCancel }: {
  creating?: boolean; label: string; busy: boolean; onLabel: (value: string) => void; onSave: () => void; onCancel: () => void
}) {
  const id = creating ? 'new-account-name' : 'account-name'
  return <form className="space-y-2" onSubmit={event => { event.preventDefault(); onSave() }}>
    <Label className="block" htmlFor={id}>{i18n.t('accountName')}</Label>
    <div className="flex flex-wrap gap-2">
      <Input id={id} className="min-w-0 flex-auto sm:flex-1" autoFocus value={label} maxLength={100}
        disabled={busy} onChange={event => onLabel(event.target.value)} />
      <Button type="submit" disabled={busy || !label.trim()}>{i18n.t(creating ? 'createAccount' : 'saveName')}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{i18n.t('cancel')}</Button>
    </div>
  </form>
}
