import React, { useState } from 'react'
import {
  Button, Command, CommandEmpty, CommandInput, CommandItem, CommandList,
  Popover, PopoverContent, PopoverTrigger
} from '@xpert-ai/plugin-shadcn-ui'
import { ChevronsUpDown } from 'lucide-react'
import type { DashboardData } from '../../../src/dashboard'
import { i18n } from './i18n'

type Props = {
  projects: DashboardData['projects']
  value?: string
  onSelect: (projectId: string) => void
}

const normalize = (text: string) => text.normalize('NFKC').trim().toLowerCase()

export function ProjectSelect({ projects, value, onSelect }: Props) {
  const [open, setOpen] = useState(false)
  const selected = projects.find(project => project.projectId === value)
  const label = selected?.name ?? i18n.t('chooseProject')

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" disabled={!projects.length}
        aria-labelledby="project-label project-value" title={label}
        className="min-w-0 w-60 max-w-full justify-between font-normal">
        <span id="project-label" className="sr-only">{i18n.t('project')}</span>
        <span id="project-value" className="truncate">{label}</span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" collisionPadding={8} aria-label={i18n.t('project')}
      className="w-80 max-w-(--radix-popover-content-available-width) p-0">
      <Command label={i18n.t('searchProject')} defaultValue={selected?.projectId}
        className="max-h-(--radix-popover-content-available-height)"
        filter={(_, search, keywords) => normalize(keywords?.[0] ?? '').includes(normalize(search)) ? 1 : 0}>
        <CommandInput placeholder={i18n.t('searchProject')} />
        <CommandList>
          <CommandEmpty className="text-muted-foreground">{i18n.t('noMatchingProject')}</CommandEmpty>
          {projects.map(project => <CommandItem key={project.projectId}
            value={project.projectId} keywords={[project.name]} data-checked={project.projectId === value}
            className="cursor-pointer data-[checked=true]:font-semibold data-[checked=true]:[&_svg]:text-primary"
            onSelect={() => {
              setOpen(false)
              if (project.projectId !== value) onSelect(project.projectId)
            }}>
            <span className="min-w-0 wrap-anywhere">{project.name}</span>
          </CommandItem>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}
