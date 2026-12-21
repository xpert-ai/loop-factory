import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Badge, Card, Check, Info, Input, Label, LockKeyhole, Plus, RefreshCw, Skeleton } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { createSecureUuid } from '@xpert-ai/plugin-sdk/browser'
import { WORKBENCH_EXTENSION_VIEW_TARGET, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import { connect, data, action, command, type Host } from './bridge'
import { accountDataSchema, type AccountData } from './data'
import { AccountNameForm, AccountSummary, Notice, SourcePicker, Status } from './account-ui'
import { i18n, type MessageKey } from './i18n'

function Accounts() {
  useRemoteLocale(i18n)
  const contextGeneration = useRef(0)
  const [host, setHost] = useState<Host | null>(null)
  const [toolId, setToolId] = useState<string | undefined>()
  const [selection, setSelection] = useState<string | undefined>()
  const [accountId, setAccountId] = useState<string | undefined>()
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [label, setLabel] = useState('')
  const newAccountId = useRef<string | null>(null)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<AccountData | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MessageKey | null>(null)
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')
  const draftOwner = useRef<string | null>(null)
  const clearDraft = () => {
    setKey(''); setEditing(false); setAdding(false); setRenaming(false); setLabel('')
    newAccountId.current = null
    setSaved(false)
  }
  useEffect(() => connect(next => {
    contextGeneration.current += 1
    i18n.setLocale(next.locale); setHost(next); setSelection(next.initialQuery?.selectionId)
    const tool = next.initialQuery?.parameters?.toolId
    setToolId(typeof tool === 'string' ? tool : undefined)
    const p = next.initialQuery?.parameters?.page
    setPage(typeof p === 'number' && Number.isInteger(p) && p > 0 ? p : 1)
    const selectedAccount = next.initialQuery?.parameters?.accountId
    setAccountId(typeof selectedAccount === 'string' ? selectedAccount : undefined)
    clearDraft(); setBusy(false)
  }, () => setRefresh(value => value + 1)), [])
  const scope = host ? `${host.instanceId}:${host.scopeRevision ?? 0}` : ''
  useEffect(() => {
    if (!host) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const query = { selectionId: selection, parameters: { page, ...(toolId ? { toolId } : {}), ...(accountId ? { accountId } : {}) } }
    const load = async (polling = false) => {
      try {
        const next = accountDataSchema.parse(await data(query))
        if (!current) return
        const { selectedTool, selected, account, accounts, page: resolvedPage } = next.meta
        // An implicit selection can change on refresh or while polling a login.
        const owner = JSON.stringify([scope, selectedTool?.id, selected?.descriptor.id,
          selected?.descriptor.sourceId, account?.agent, account?.id])
        if (draftOwner.current !== null && draftOwner.current !== owner) {
          contextGeneration.current += 1
          clearDraft()
          setBusy(false)
        }
        draftOwner.current = owner
        setResult(next)
        if (resolvedPage !== page) setPage(resolvedPage)
        else if (accounts.some(item => ['signing_in', 'stopping'].includes(item.state)))
          timer = setTimeout(() => void load(true), 3000)
      } catch {
        if (!current) return
        setError(polling ? 'failed' : 'catalogFailed')
        if (polling) timer = setTimeout(() => void load(true), 3000)
      } finally {
        if (current && !polling) setLoading(false)
      }
    }
    setLoading(true); setError(null); setResult(null)
    void load()
    return () => { current = false; clearTimeout(timer) }
  }, [scope, selection, toolId, accountId, page, refresh])
  const choose = async (id: string | undefined, nextPage = page, nextTool?: string) => {
    clearDraft()
    setToolId(nextTool); setSelection(id); setAccountId(undefined); setPage(nextPage)
    if (!host) return
    try { await command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: WORKBENCH_EXTENSION_VIEW_TARGET,
      viewKey: host.manifest.key, selectionId: id, parameters: { page: nextPage, ...(nextTool ? { toolId: nextTool } : {}) } }) }
    catch { setError('navigationFailed') }
  }
  const mutate = async (name: 'configure_key' | 'sign_out' | 'start_login' | 'cancel_login' | 'set_default' | 'rename_account') => {
    const account = result?.meta.account
    if (!account || busy || !result.meta.localManagement?.allowedActions.includes(name)) return
    setBusy(true); setError(null); setSaved(false)
    const generation = contextGeneration.current
    const submittedKey = key
    setKey('')
    try {
      await action(name, { agent: account.agent, accountId: account.id, revision: account.revision,
        ...(name === 'configure_key' ? { apiKey: submittedKey } : {}),
        ...(name === 'set_default' ? { defaultRevision: result.meta.defaultRevision } : {}),
        ...(name === 'rename_account' ? { label } : {}) })
      if (generation !== contextGeneration.current) return
      setEditing(false); setRenaming(false); setSaved(true); setRefresh(value => value + 1)
    } catch { if (generation === contextGeneration.current) setError('failed') }
    finally { if (generation === contextGeneration.current) setBusy(false) }
  }
  const chooseAccount = async (id: string) => {
    clearDraft()
    setAccountId(id)
    if (!host) return
    try { await command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: WORKBENCH_EXTENSION_VIEW_TARGET,
      viewKey: host.manifest.key, selectionId: selection, parameters: { page, accountId: id, ...(toolId ? { toolId } : {}) } }) }
    catch { setError('navigationFailed') }
  }
  const createAccount = async () => {
    if (!result?.meta.selected || !result.meta.localManagement?.allowedActions.includes('create_account') || busy || !label.trim()) return
    setBusy(true); setError(null)
    const generation = contextGeneration.current
    const id = newAccountId.current ?? (newAccountId.current = createSecureUuid())
    try {
      await action('create_account', { agent: result.meta.selected.descriptor.agent, accountId: id, label })
      if (generation !== contextGeneration.current) return
      newAccountId.current = null; setAdding(false); setLabel('')
      await chooseAccount(id); setRefresh(value => value + 1)
    } catch { if (generation === contextGeneration.current) setError('failed') }
    finally { if (generation === contextGeneration.current) setBusy(false) }
  }
  const openManagement = async () => {
    const entry = result?.meta.selected?.status.management
    if (!entry || busy) return
    setBusy(true)
    const generation = contextGeneration.current
    try { await command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: WORKBENCH_EXTENSION_VIEW_TARGET,
      viewKey: entry.viewKey, selectionId: entry.selectionId }) }
    catch { if (generation === contextGeneration.current) setError('navigationFailed') }
    finally { if (generation === contextGeneration.current) setBusy(false) }
  }
  const selected = result?.meta.selected, account = result?.meta.account
  const management = result?.meta.localManagement
  const deviceLogin = management?.methods.find(method => method.action === 'start_login')
  const apiKey = management?.methods.find(method => method.action === 'configure_key')
  const tool = result?.meta.selectedTool
  const many = !!result && result.meta.total > 4
  const meta = result?.meta
  const accountPending = account?.state === 'signing_in' || account?.state === 'stopping'
  const canSignIn = deviceLogin && account && account.state !== 'ready' && !accountPending

  return <main className="accounts" aria-busy={loading || busy}>
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">{i18n.t('title')}</h1>
          <p className="text-sm text-muted-foreground">{i18n.t('description')}</p>
        </div>
        <Button variant="outline" aria-label={i18n.t('refresh')} disabled={loading || busy} onClick={() => setRefresh(value => value + 1)}>
          <RefreshCw aria-hidden="true" className={loading ? 'motion-safe:animate-spin' : ''} />
          <span className="refresh-label">{i18n.t('refresh')}</span>
        </Button>
      </header>
      {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{i18n.t(error)}</p>}
      {saved && <p role="status" className="flex items-center gap-2 text-sm text-success"><Check aria-hidden="true" />{i18n.t('saved')}</p>}
      {loading && <div role="status" className="space-y-4">
        <span className="sr-only">{i18n.t('loading')}</span>
        <Skeleton className="h-16" /><Skeleton className="h-32" />
      </div>}
      {!loading && result && meta && <div className={many ? 'grid gap-5 md:grid-cols-[minmax(14rem,17rem)_minmax(0,1fr)]' : 'space-y-5'}>
        <nav aria-label={i18n.t('source')} className="space-y-3">
          {!meta.total && <Notice>{i18n.t('empty')}</Notice>}
          {!!meta.total && <SourcePicker result={result} busy={busy} onSelect={(id, tool) => void choose(id, page, tool)} />}
          {meta.total > meta.pageSize && <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" disabled={page === 1 || busy} onClick={() => void choose(selection, page-1, toolId)}>{i18n.t('previous')}</Button>
            <span className="text-sm">{i18n.t('page', { page })}</span>
            <Button variant="outline" disabled={page * meta.pageSize >= meta.total || busy} onClick={() => void choose(selection, page+1, toolId)}>{i18n.t('next')}</Button>
          </div>}
        </nav>
        <div className="min-w-0 space-y-3">
        {tool && many && <div className="flex min-w-0 flex-wrap items-center gap-2 border-b pb-3">
          <h2 className="font-semibold">{tool.displayName}</h2>
          <Badge variant="secondary">{tool.version}</Badge>
          {selected && <span className="text-sm text-muted-foreground">{i18n.label(selected.descriptor.label)}</span>}
        </div>}
        {tool && !selected && <Notice>{i18n.t(tool.profileKnown ? 'noSourceDetail' : 'unknownDetail', { agent: tool.displayName })}</Notice>}
        {meta.missingSelection && <Notice>{i18n.t('missing')}</Notice>}
        {selected && <section className="space-y-3 pt-1" aria-label={i18n.t('personal')}>
          {meta.localManagement ? <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                {i18n.t('accountList')}
                <Badge variant="secondary" className="tabular-nums">{meta.accounts.length}</Badge>
              </h2>
              <Button disabled={busy || !meta.localManagement.encryptionReady || adding} onClick={() => {
                setAdding(true); setRenaming(false); setEditing(false); setKey(''); setLabel(''); setSaved(false); newAccountId.current = null
              }}><Plus aria-hidden="true" />{i18n.t('addAccount')}</Button>
            </div>
            {management?.disabled && <Notice>{i18n.t('runtimeDisabled', { agent: tool?.displayName ?? account?.agent ?? '' })}</Notice>}
            {!meta.localManagement.encryptionReady && <Notice>{i18n.t('keyUnavailable')}</Notice>}
            {meta.missingAccountSelection && <Notice>{i18n.t('missingAccount')}</Notice>}
            {adding && <Card className="gap-0 p-4">
              <AccountNameForm creating busy={busy} label={label} onLabel={setLabel} onSave={() => void createAccount()} onCancel={() => setAdding(false)} />
            </Card>}
            {!meta.accounts.length && !adding && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{i18n.t('noAccounts')}</p>}
            {meta.accounts.length > 0 && <Card className="gap-0 divide-y py-0">
              {meta.accounts.map(item => item.id !== account?.id ?
                <Button key={item.id} variant="ghost" disabled={busy} onClick={() => void chooseAccount(item.id)}
                  aria-label={item.label} aria-expanded={false}
                  className="h-auto w-full justify-start gap-3 rounded-none p-4 text-left whitespace-normal focus-visible:ring-inset">
                  <AccountSummary item={item} />
                </Button> :
                <div key={item.id} className="space-y-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex min-w-0 flex-[1_1_11rem] items-center gap-3">
                      <AccountSummary item={account} active identity={account.identity} />
                    </div>
                    <div className="ms-auto flex flex-wrap items-center gap-2">
                      {!renaming && <Button variant="ghost" disabled={busy} onClick={() => {
                        setRenaming(true); setAdding(false); setEditing(false); setKey(''); setLabel(account.label)
                      }}>{i18n.t('rename')}</Button>}
                      {!account.isDefault && <Button variant="outline" disabled={busy || account.state !== 'ready'}
                        onClick={() => void mutate('set_default')}>{i18n.t('setDefault')}</Button>}
                    </div>
                  </div>
                  {renaming && <AccountNameForm busy={busy} label={label} onLabel={setLabel}
                    onSave={() => void mutate('rename_account')} onCancel={() => setRenaming(false)} />}
                  {apiKey && !deviceLogin && <p className="text-sm text-muted-foreground">{i18n.t('keyOnly')}</p>}
                  {canSignIn && !deviceLogin.enabled && <Notice>{i18n.t('nativeUnavailable')}</Notice>}
                  {account.loginUnavailable && <Notice>{i18n.t('loginUnavailable')}</Notice>}
                  {deviceLogin && account.state === 'signing_in' && <div className="space-y-3 rounded-md bg-muted/50 p-4">
                    {account.challenge ? <>
                      <p className="text-sm">{i18n.t('deviceInstructions')}</p>
                      <code className="block select-all text-xl font-semibold tracking-widest">{account.challenge.code}</code>
                      <a className="text-sm underline" href={account.challenge.url} target="_blank" rel="noopener noreferrer">{i18n.t('openLogin')}</a>
                      <p className="text-xs text-muted-foreground">{i18n.t('deviceExpiry', { time: i18n.date(account.challenge.expiresAt, { hour: '2-digit', minute: '2-digit' }) })}</p>
                    </> : <p role="status" className="text-sm">{i18n.t('waitingCode')}</p>}
                    <Button variant="outline" disabled={busy} onClick={() => void mutate('cancel_login')}>{i18n.t('cancelLogin')}</Button>
                  </div>}
                  {account.state === 'stopping' && <Notice>{i18n.t('signOutPending')}</Notice>}
                  {account.state === 'ready' && !account.executionReady && !management?.disabled && <Notice>{i18n.t('executionUnavailable')}</Notice>}
                  {!accountPending && (editing ? <form className="space-y-2 border-t pt-4" onSubmit={event => {
                    event.preventDefault(); void mutate('configure_key')
                  }}>
                    <Label className="block" htmlFor="api-key">{i18n.t('apiKey')}</Label>
                    <Input id="api-key" type="password" autoComplete="off" autoFocus value={key} onChange={event => setKey(event.target.value)} disabled={busy} />
                    <p className="text-xs text-muted-foreground">{i18n.t('keyHint')}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button type="submit" disabled={busy || !key.trim()}>{i18n.t('save')}</Button>
                      <Button type="button" variant="outline" disabled={busy} onClick={() => { setKey(''); setEditing(false) }}>{i18n.t('cancel')}</Button>
                    </div>
                  </form> : <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {canSignIn && <Button variant={deviceLogin.enabled ? 'default' : 'outline'}
                      disabled={!deviceLogin.enabled || busy} onClick={() => void mutate('start_login')}>{i18n.t('native')}</Button>}
                    {apiKey && <Button variant={account.state === 'ready' || (canSignIn && deviceLogin.enabled) ? 'outline' : 'default'}
                      disabled={!apiKey.enabled || busy} onClick={() => { setAdding(false); setRenaming(false); setEditing(true) }}>
                      <LockKeyhole aria-hidden="true" />{i18n.t('configure')}
                    </Button>}
                    {account.state === 'ready' && <Button variant="ghost" className="ms-auto hover:bg-destructive/10 hover:text-destructive"
                      disabled={busy} onClick={() => void mutate('sign_out')}>{i18n.t('signOut')}</Button>}
                  </div>)}
                </div>
              )}
            </Card>}
            {!!meta.accounts.length && <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="size-4 shrink-0" aria-hidden="true" />{i18n.t('defaultHint')}
            </p>}
          </> : <Card className="flex-row flex-wrap items-center gap-3 p-4">
            <h2 className="font-semibold">{selected.descriptor.agent}</h2>
            <Status state={selected.status.state} />
            {selected.status.management ?
              <Button className="ms-auto" disabled={busy} onClick={() => void openManagement()}>{i18n.t('manage')}</Button> :
              <p className="text-sm text-muted-foreground">{i18n.t('sourceUnavailable')}</p>}
          </Card>}
        </section>}
        </div>
      </div>}
    </div>
  </main>
}
createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><Accounts /></RemoteI18nProvider>)
