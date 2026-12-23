import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { data } from '../remote-components/dashboard/src/bridge'
import type { Selection } from '../remote-components/dashboard/src/navigation'
import { useDashboard } from '../remote-components/dashboard/src/use-dashboard'

jest.mock('../remote-components/dashboard/src/bridge', () => ({ data: jest.fn() }))

const read = jest.mocked(data)
const ready = { status: 'ready', value: {} }
const response = (id: string) => ({
  meta: { selectedProjectId: id, projects: [{ projectId: id, name: id, archived: false }],
    analytics: ready, catalog: ready, preflight: ready }
})

function dashboard() {
  const root = createRoot(document.createElement('div'))
  let state: ReturnType<typeof useDashboard>
  let selection: Selection = { projectId: 'project', tab: 'overview', days: 30, page: 1, filter: 'all' }
  function Panel({ scope, refresh }: { scope: string; refresh: number }) {
    state = useDashboard(scope, selection, refresh)
    return null
  }
  return {
    async visit(next: Partial<Selection> = {}, refresh = 0, scope = 'host') {
      selection = { ...selection, ...next }
      await act(async () => { root.render(createElement(Panel, { scope, refresh })) })
      return state
    },
    state: () => state,
    unmount: () => act(() => root.unmount())
  }
}

let panel: ReturnType<typeof dashboard>
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  read.mockReset().mockResolvedValue(response('project'))
  panel = dashboard()
})
afterEach(() => panel.unmount())

function expectHidden() {
  expect(panel.state()).toMatchObject({
    error: true, loading: false, checking: false, projects: [], result: undefined, report: undefined,
    portfolio: undefined, overview: undefined, catalog: undefined
  })
}

test('a denied overview hides the retained SOP catalog until an explicit refresh succeeds', async () => {
  await panel.visit()
  expect((await panel.visit({ tab: 'sops' })).result?.catalog?.status).toBe('ready')
  read.mockRejectedValueOnce(new Error('403'))
  await panel.visit({ tab: 'overview', days: 7 })
  expectHidden()
  await panel.visit({ tab: 'sops' })
  expectHidden()
  expect(read).toHaveBeenCalledTimes(3)
  const restored = await panel.visit({}, 1)
  expect(restored.result?.catalog?.status).toBe('ready')
  expect(read).toHaveBeenCalledTimes(4)
})

test('failed preflight cannot expose cached results when closing the check or switching tabs', async () => {
  await panel.visit({ tab: 'sops', preflightSop: 'first' })
  expect(panel.state().report?.status).toBe('ready')
  read.mockRejectedValueOnce(new Error('request_failed'))
  await panel.visit({ preflightSop: 'second' })
  expectHidden()
  await panel.visit({ preflightSop: undefined })
  expectHidden()
  await panel.visit({ tab: 'overview' })
  expectHidden()
})

test('an in-flight permission denial also invalidates a different tab of the same project', async () => {
  await panel.visit({ tab: 'sops' })
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit({ tab: 'overview' })
  await panel.visit({ tab: 'sops' })
  await act(async () => pending.reject(new Error('403')))
  expectHidden()
})

test('a late successful catalog cannot restore access after overview denial', async () => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit({ tab: 'sops' })
  read.mockRejectedValueOnce(new Error('403'))
  await panel.visit({ tab: 'overview' })
  await act(async () => pending.resolve(response('project')))
  await panel.visit({ tab: 'sops' })
  expectHidden()
})

test.each(['project', 'host', 'refresh'])('ignores a delayed denial from the previous %s', async change => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit()
  const id = change === 'project' ? 'other' : 'project'
  read.mockResolvedValueOnce(response(id))
  await panel.visit({ projectId: id }, change === 'refresh' ? 1 : 0, change === 'host' ? 'new' : 'host')
  await act(async () => pending.reject(new Error('403')))
  expect(panel.state().error).toBe(false)
  expect(panel.state().result?.selectedProjectId).toBe(id)
})

test('a mismatched response fails closed and does not block the next project', async () => {
  read.mockResolvedValueOnce(response('wrong'))
  await panel.visit({ tab: 'sops' })
  expectHidden()
  read.mockResolvedValueOnce(response('other'))
  expect((await panel.visit({ projectId: 'other' })).result?.selectedProjectId).toBe('other')
})

test('authorized tab and date changes preserve lazy loading and do not repeat discovery', async () => {
  await panel.visit()
  await panel.visit({ tab: 'sops' })
  await panel.visit({ tab: 'overview' })
  await panel.visit({ days: 7 })
  await panel.visit({ tab: 'sops' })
  expect(read.mock.calls.map(([query]) => query.parameters)).toEqual(
    ['overview', 'catalog', 'overview'].map(section => expect.objectContaining({ section }))
  )
  expect(panel.state().result?.catalog?.status).toBe('ready')
})

test('visiting all tabs again reuses the same snapshots and the expanded preflight', async () => {
  const overview = await panel.visit()
  const checks = await panel.visit({ tab: 'sops', preflightSop: 'first' })
  const summary = { meta: { selectedProjectId: null, projects: overview.projects, portfolio: { instances: 3 } } }
  read.mockResolvedValueOnce(summary)
  await panel.visit({ tab: 'portfolio', selection: 'project' })
  for (let i = 0; i < 2; i++) {
    const runs = await panel.visit({ tab: 'overview' })
    expect(runs.loading).toBe(false)
    expect(runs.result).toBe(overview.result)
    const sops = await panel.visit({ tab: 'sops' })
    expect(sops.checking).toBe(false)
    expect(sops.report).toBe(checks.report)
    expect((await panel.visit({ tab: 'portfolio' })).result).toBe(summary.meta)
  }
  expect(read.mock.calls.map(([query]) => query.parameters)).toEqual(
    ['overview', 'catalog', 'preflight', 'portfolio'].map(section => expect.objectContaining({ section }))
  )
  const refreshed = await panel.visit({ tab: 'overview' }, 1)
  expect(refreshed.portfolio).toBeUndefined()
  expect(refreshed.catalog).toBeUndefined()
  expect(refreshed.report).toBeUndefined()
  expect(read).toHaveBeenCalledTimes(5)
})

test('switching away and back shares the pending request and accepts its result while hidden', async () => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit()
  await panel.visit({ tab: 'sops' })
  expect((await panel.visit({ tab: 'overview' })).loading).toBe(true)
  await panel.visit({ tab: 'sops' })
  const reply = response('project')
  await act(async () => pending.resolve(reply))
  expect((await panel.visit({ tab: 'overview' })).result).toBe(reply.meta)
  expect(read).toHaveBeenCalledTimes(2)
})

test('a denial from a pending portfolio also clears the visible single-project tab', async () => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit({ tab: 'portfolio', selection: 'project' })
  await panel.visit({ tab: 'overview' })
  await act(async () => pending.reject(new Error('403')))
  expectHidden()
  await panel.visit({ tab: 'portfolio' })
  expectHidden()
  expect(read).toHaveBeenCalledTimes(2)
})

test('returning to a project does not revive the previous request context', async () => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit({ tab: 'sops' })
  read.mockResolvedValueOnce(response('other'))
  await panel.visit({ projectId: 'other' })
  await panel.visit({ projectId: 'project' })
  await act(async () => pending.reject(new Error('403')))
  expect(panel.state().error).toBe(false)
  expect(panel.state().result?.selectedProjectId).toBe('project')
})

test('an unavailable section in an authorized response retains project access', async () => {
  const result = response('project')
  read.mockResolvedValueOnce({ meta: { ...result.meta, catalog: { status: 'unavailable', code: 'catalog_unavailable' } } })
  const state = await panel.visit({ tab: 'sops' })
  expect(state.error).toBe(false)
  expect(state.result?.catalog?.status).toBe('unavailable')
  expect(state.projects).toHaveLength(1)
})

test('a pending refresh cannot expose the old project list, catalog or preflight', async () => {
  await panel.visit({ tab: 'sops', preflightSop: 'first' })
  expect(panel.state().report?.status).toBe('ready')
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  expect(await panel.visit({}, 1)).toMatchObject({
    loading: true, projects: [], result: undefined, report: undefined
  })
  await act(async () => pending.reject(new Error('request_failed')))
  expectHidden()
  expect(read).toHaveBeenCalledTimes(3)
})

test('stale errors cannot undo a denial in the next access context', async () => {
  const pending = Promise.withResolvers<unknown>()
  read.mockReturnValueOnce(pending.promise)
  await panel.visit({ tab: 'sops' })
  read.mockRejectedValueOnce(new Error('403'))
  await panel.visit({ projectId: 'other' })
  expectHidden()
  await act(async () => pending.reject(new Error('request_failed')))
  await panel.visit({ tab: 'overview' })
  expectHidden()
  expect(read).toHaveBeenCalledTimes(2)
})

it('clears every prior portfolio response when a project is revoked or the selection changes', async () => {
  const selection = { tab: 'portfolio' as const, projectId: undefined, selection: 'one' }
  read.mockResolvedValueOnce({ meta: { selectedProjectId: null, portfolio: { instances: 4 }, projects: [{ projectId: 'one' }] } })
  const first = await panel.visit(selection)
  expect(first.result?.portfolio?.instances).toEqual(4)
  read.mockRejectedValueOnce(new Error('revoked'))
  const denied = await panel.visit({ ...selection, selection: 'one,two' })
  expect(denied.error).toBe(true)
  expect(denied.projects).toEqual([])
  expect(denied.result).toBeUndefined()
})
