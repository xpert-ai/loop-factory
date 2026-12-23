import { WORKBENCH_EXTENSION_VIEW_TARGET, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import { pipelineTarget } from '../../../src/navigation'
import { command, type Host } from './bridge'
export type Selection = { projectId?: string; days: 7 | 30 | 90; page: number;
  filter: 'all' | 'needsYou' | 'running' | 'failed' | 'blocked' | 'unknown' | 'completed' | 'cancelled'; tab: 'portfolio' | 'overview' | 'sops'; selection?: string; previous?: boolean;
  preflightSop?: string; bindingId?: string }
export function fromHost(host: Host): Selection {
  const p = host.initialQuery?.parameters ?? {}
  const projectId = typeof p.projectId === 'string' ? p.projectId : host.runtimeScope?.projectId ?? undefined
  return { ...(projectId ? { projectId } : {}), days: p.days === 7 || p.days === 90 ? p.days : 30,
    page: typeof p.page === 'number' && Number.isInteger(p.page) && p.page > 0 && p.page <= 10000 ? p.page : 1,
    filter: ['needsYou', 'running', 'failed', 'blocked', 'unknown', 'completed', 'cancelled'].includes(String(p.filter)) ? p.filter as Selection['filter'] : 'all',
    tab: p.tab === 'sops' ? 'sops' : p.tab === 'portfolio' || (!projectId && p.tab !== 'overview') ? 'portfolio' : 'overview',
    ...(typeof p.selection === 'string' ? { selection: p.selection } : {}),
    ...(p.previous === true ? { previous: true } : {}),
    ...(typeof p.preflightSop === 'string' ? { preflightSop: p.preflightSop } : {}),
    ...(typeof p.bindingId === 'string' ? { bindingId: p.bindingId } : {}) }
}
export const openPipeline = (projectId: string, instanceId: string) => command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { ...pipelineTarget(projectId, instanceId) })
export const rememberSelection = (viewKey: string, selection: Selection) => command(WORKBENCH_NAVIGATION_OPEN_COMMAND, {
  target: WORKBENCH_EXTENSION_VIEW_TARGET, viewKey, parameters: selection
})
