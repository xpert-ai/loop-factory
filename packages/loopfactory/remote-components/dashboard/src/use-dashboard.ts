import { useCallback, useEffect, useState } from 'react'
import type { DashboardData, DashboardQuery } from '../../../src/dashboard'
import { data } from './bridge'
import type { Selection } from './navigation'

type Response = { key: string; result: DashboardData }

// Only retain a response for the exact panel, project and host context that requested it.
function useSection(scope: string, parameters: DashboardQuery, enabled: boolean, onFailure: () => void) {
  const key = JSON.stringify([scope, parameters])
  const [response, setResponse] = useState<Response>()
  useEffect(() => {
    setResponse(undefined)
    if (!scope || !enabled) return
    let current = true
    // A late denial still applies after leaving this tab. Only a new access context supersedes it.
    void data({ parameters }).then(value => {
      const result = (value as { meta: DashboardData }).meta
      if (result.selectedProjectId !== (parameters.projectId ?? null)) throw new Error('project_changed')
      if (current) setResponse({ key, result })
    }).catch(onFailure)
    return () => { current = false }
  }, [key, enabled, onFailure])
  return enabled && response?.key === key ? response : undefined
}

export function useDashboard(scopeKey: string, selection: Selection, refresh: number) {
  const { projectId, days, page, filter, tab, preflightSop, bindingId } = selection
  const scope = scopeKey && JSON.stringify([scopeKey, refresh])
  const [projects, setProjects] = useState<{ scope: string; items: DashboardData['projects'] }>()
  const [requested, setRequested] = useState('')
  const projectKey = JSON.stringify([scope, projectId])
  // Use object identity so even a return to the same project starts a distinct access context.
  const [access, setAccess] = useState({ key: projectKey, failed: false })
  if (access.key !== projectKey) setAccess({ key: projectKey, failed: false })
  const { failed } = access
  const onFailure = useCallback(() => {
    setAccess(current => current === access && !current.failed ? { ...current, failed: true } : current)
  }, [access])
  const overview = useSection(scope, { projectId, days, page, filter, section: 'overview' },
    !failed && (!projectId || tab === 'overview'), onFailure)
  // Start discovery on first visit only. A date or filter change must not restart the catalog query.
  useEffect(() => {
    if (failed) setRequested('')
    else if (tab === 'sops' && projectId) setRequested(projectKey)
    else if (requested !== projectKey) setRequested('')
  }, [projectKey, tab, requested, failed])
  const catalog = useSection(scope, { projectId, section: 'catalog' },
    !failed && Boolean(projectId) && (tab === 'sops' || requested === projectKey), onFailure)
  const check = useSection(scope, { projectId, section: 'preflight', preflightSop, bindingId },
    !failed && tab === 'sops' && !!preflightSop && catalog?.result.catalog?.status === 'ready', onFailure)
  const active = projectId && tab === 'sops' ? catalog : overview
  useEffect(() => {
    if (failed) setProjects(undefined)
    else if (active?.result) setProjects({ scope, items: active.result.projects })
  }, [scope, active, failed])
  return {
    projects: failed ? [] : active?.result?.projects ?? (projects?.scope === scope ? projects.items : []),
    result: failed ? undefined : active?.result,
    error: failed,
    loading: !failed && !active,
    checking: !failed && tab === 'sops' && Boolean(preflightSop && !check),
    report: failed ? undefined : check?.result.preflight
  }
}
