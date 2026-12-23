import { useCallback, useEffect, useState } from 'react'
import type { DashboardData, DashboardQuery } from '../../../src/dashboard'
import { data } from './bridge'
import type { Selection } from './navigation'

type Response = { key: string; result?: DashboardData }

// One slot per section. Leaving a tab keeps its matching request or result alive.
function useSection(scope: string, parameters: DashboardQuery, visible: boolean, onFailure: () => void) {
  const key = JSON.stringify([scope, parameters])
  const [response, setResponse] = useState<Response>()
  const enabled = Boolean(scope) && (visible || response?.key === key)
  useEffect(() => {
    if (!enabled) {
      setResponse(undefined)
      return
    }
    setResponse({ key })
    let current = true
    // A late denial still applies after leaving this tab. Only a new access context supersedes it.
    void data({ parameters }).then(value => {
      const result = (value as { meta: DashboardData }).meta
      if (result.selectedProjectId !== (parameters.projectId ?? null)) throw new Error('project_changed')
      if (current) setResponse({ key, result })
    }).catch(onFailure)
    return () => { current = false }
  }, [key, enabled, onFailure])
  return enabled && response?.key === key ? response.result : undefined
}

export function useDashboard(scopeKey: string, selection: Selection, refresh: number) {
  const { projectId, days, page, filter, tab, preflightSop, bindingId } = selection
  const scope = scopeKey && JSON.stringify([scopeKey, refresh])
  const [projects, setProjects] = useState<{ scope: string; items: DashboardData['projects'] }>()
  // The first visit to the portfolio defaults to the current project.
  const projectKey = JSON.stringify([scope, projectId, selection.selection ?? projectId])
  // Use object identity so even a return to the same project starts a distinct access context.
  const [access, setAccess] = useState({ key: projectKey, failed: false })
  if (access.key !== projectKey) setAccess({ key: projectKey, failed: false })
  const { failed } = access
  const onFailure = useCallback(() => {
    setAccess(current => current === access && !current.failed ? { ...current, failed: true } : current)
  }, [access])
  const requestScope = scope && !failed ? projectKey : ''
  const portfolio = useSection(requestScope,
    { selection: selection.selection, days, previous: selection.previous, section: 'portfolio' },
    tab === 'portfolio', onFailure)
  const overview = useSection(requestScope, { projectId, days, page, filter, section: 'overview' },
    tab === 'overview' || (tab === 'sops' && !projectId), onFailure)
  const catalog = useSection(requestScope, { projectId, section: 'catalog' },
    tab === 'sops' && !!projectId, onFailure)
  const check = useSection(requestScope, { projectId, section: 'preflight', preflightSop, bindingId },
    tab === 'sops' && !!preflightSop && catalog?.catalog?.status === 'ready', onFailure)
  const active = tab === 'portfolio' ? portfolio : tab === 'sops' && projectId ? catalog : overview
  useEffect(() => {
    if (failed) setProjects(undefined)
    else if (active) setProjects({ scope, items: active.projects })
  }, [scope, active, failed])
  return {
    onFailure, portfolio, overview, catalog: catalog?.catalog,
    projects: failed ? [] : active?.projects ?? (projects?.scope === scope ? projects.items : []),
    result: active,
    error: failed,
    loading: !failed && !active,
    checking: !failed && tab === 'sops' && Boolean(preflightSop && !check),
    report: check?.preflight
  }
}
