import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Badge, Input, Label } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { createSecureUuid } from '@xpert-ai/plugin-sdk/browser'
import { WORKBENCH_EXTENSION_VIEW_TARGET, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import { connect, data, action, command, type Host } from './bridge'
import { accountDataSchema, type AccountData } from './data'
import { i18n, stateLabel, type MessageKey } from './i18n'

function Accounts() {
  useRemoteLocale(i18n)
  const contextGeneration = useRef(0)
  const [host, setHost] = useState<Host | null>(null)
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
  useEffect(() => connect(next => {
    contextGeneration.current += 1
    i18n.setLocale(next.locale); setHost(next); setSelection(next.initialQuery?.selectionId)
    const p = next.initialQuery?.parameters?.page
    setPage(typeof p === 'number' && Number.isInteger(p) && p > 0 ? p : 1)
    const selectedAccount = next.initialQuery?.parameters?.accountId
    setAccountId(typeof selectedAccount === 'string' ? selectedAccount : undefined)
    setKey(''); setEditing(false); setAdding(false); setRenaming(false); setLabel(''); newAccountId.current = null; setBusy(false); setSaved(false)
  }, () => setRefresh(value => value + 1)), [])
  const scope = host ? `${host.instanceId}:${host.scopeRevision ?? 0}` : ''
  useEffect(() => {
    if (!host) return
    let current = true
    setLoading(true); setError(null); setResult(null)
    void data({ selectionId: selection, parameters: { page, ...(accountId ? { accountId } : {}) } }).then(value => {
      if (current) setResult(accountDataSchema.parse(value))
    }).catch(() => { if (current) setError('failed') }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [scope, selection, accountId, page, refresh])
  const choose = async (id: string | undefined, nextPage = page) => {
    setSelection(id); setAccountId(undefined); setPage(nextPage); setEditing(false); setAdding(false); setRenaming(false); setKey(''); setSaved(false)
    if (!host) return
    try { await command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: WORKBENCH_EXTENSION_VIEW_TARGET,
      viewKey: host.manifest.key, selectionId: id, parameters: { page: nextPage } }) }
    catch { setError('navigationFailed') }
  }
  useEffect(() => {
    if (!result?.meta.accounts.some(item => ['signing_in', 'stopping'].includes(item.state))) return
    let current = true
    const timer = setInterval(() => {
      void data({ selectionId: selection, parameters: { page, ...(accountId ? { accountId } : {}) } }).then(value => {
        if (current) setResult(accountDataSchema.parse(value))
      }).catch(() => { if (current) setError('failed') })
    }, 3000)
    return () => { current = false; clearInterval(timer) }
  }, [scope, selection, accountId, page, result?.meta.accounts.some(item => ['signing_in', 'stopping'].includes(item.state))])
  const mutate = async (name: 'configure_key' | 'sign_out' | 'start_login' | 'cancel_login' | 'set_default' | 'rename_account') => {
    const account = result?.meta.account
    if (!account || busy) return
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
    setAccountId(id); setEditing(false); setAdding(false); setRenaming(false); setKey(''); setSaved(false)
    if (!host) return
    try { await command(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: WORKBENCH_EXTENSION_VIEW_TARGET,
      viewKey: host.manifest.key, selectionId: selection, parameters: { page, accountId: id } }) }
    catch { setError('navigationFailed') }
  }
  const createAccount = async () => {
    if (!result?.meta.selected || busy || !label.trim()) return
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
  const claudeDisabled = !!result?.meta.localManagement && selected?.status.reason === 'claude_runtime_disabled'
  return <main className="accounts p-4 space-y-4" aria-busy={loading || busy}>
    <header className="flex items-start gap-4 border-b pb-4">
      <div className="min-w-0 flex-1"><h1 className="text-lg font-semibold">{i18n.t('title')}</h1><p className="mt-1 text-sm text-muted-foreground">{i18n.t('description')}</p></div>
      <Button variant="outline" disabled={loading || busy} onClick={() => setRefresh(value => value + 1)}>{i18n.t('refresh')}</Button>
    </header>
    {error && <p role="alert" className="text-sm text-destructive">{i18n.t(error)}</p>}
    {saved && <p role="status" className="text-sm">{i18n.t('saved')}</p>}
    {loading && <p role="status" className="py-8 text-muted-foreground">{i18n.t('loading')}</p>}
    {!loading && result && <div className="grid gap-6 md:grid-cols-[minmax(180px,1fr)_minmax(0,2fr)]">
      <nav aria-label={i18n.t('source')} className="space-y-2">
        {!result.items.length && <p className="text-sm text-muted-foreground">{i18n.t('empty')}</p>}
        {result.items.map(source => <Button key={source.descriptor.id} variant={selected?.descriptor.id === source.descriptor.id ? 'secondary' : 'ghost'}
          className="w-full h-auto min-h-11 justify-start text-left" disabled={busy} aria-current={selected?.descriptor.id === source.descriptor.id ? 'page' : undefined}
          onClick={() => void choose(source.descriptor.id)}><span className="min-w-0"><span className="block break-words">{source.descriptor.agent}</span>
            <span className="block text-xs font-normal text-muted-foreground break-words">{i18n.label(source.descriptor.label)}</span></span></Button>)}
        {result.meta.total > result.meta.pageSize && <div className="flex flex-wrap gap-2 items-center">
          <Button variant="outline" disabled={page === 1 || busy} onClick={() => void choose(selection,page-1)}>{i18n.t('previous')}</Button>
          <span className="text-sm">{i18n.t('page',{page})}</span><Button variant="outline" disabled={page*result.meta.pageSize>=result.meta.total || busy} onClick={() => void choose(selection,page+1)}>{i18n.t('next')}</Button>
        </div>}
      </nav>
      <section className="min-w-0 space-y-4" aria-label={i18n.t('personal')}>
        {result.meta.missingSelection && <p role="status">{i18n.t('missing')}</p>}
        {selected && <><div className="flex flex-wrap gap-3 items-center border-b pb-3"><h2 className="font-medium">{selected.descriptor.agent}</h2>
          <Badge variant="secondary">{stateLabel(selected.status.state)}</Badge></div>
          {claudeDisabled && <p role="status" className="text-sm text-muted-foreground">{i18n.t('claudeDisabled')}</p>}
          {result.meta.localManagement && <div className="space-y-3 border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-medium">{i18n.t('accountList')}</h3>
              <Button variant="outline" disabled={busy || !result.meta.localManagement.encryptionReady} onClick={() => {
                setAdding(true); setRenaming(false); setEditing(false); setLabel(''); newAccountId.current = null
              }}>{i18n.t('addAccount')}</Button></div>
            <p className="text-xs text-muted-foreground">{i18n.t('defaultHint')}</p>
            <nav aria-label={i18n.t('accountList')} className="flex flex-wrap gap-2">
              {result.meta.accounts.map(item => <Button key={item.id} variant={account?.id === item.id ? 'secondary' : 'outline'}
                aria-pressed={account?.id === item.id} disabled={busy} onClick={() => void chooseAccount(item.id)}>
                <span className="break-words">{item.label}</span>{item.isDefault && <Badge variant="secondary">{i18n.t('defaultAccount')}</Badge>}
              </Button>)}
            </nav>
            {!result.meta.accounts.length && <p className="text-sm text-muted-foreground">{i18n.t('noAccounts')}</p>}
            {adding && <form className="space-y-3 max-w-lg" onSubmit={event => { event.preventDefault(); void createAccount() }}>
              <Label htmlFor="new-account-name">{i18n.t('accountName')}</Label>
              <Input id="new-account-name" value={label} maxLength={100} disabled={busy} onChange={event => setLabel(event.target.value)} />
              <div className="flex gap-2"><Button type="submit" disabled={busy || !label.trim()}>{i18n.t('createAccount')}</Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setAdding(false)}>{i18n.t('cancel')}</Button></div>
            </form>}
          </div>}
          {result.meta.missingAccountSelection && <p role="status">{i18n.t('missingAccount')}</p>}
          {account ? <>
            <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{account.label}</h3>
              <Badge variant="secondary">{stateLabel(account.state)}</Badge>
              {account.inUse && <Badge variant="secondary">{i18n.t('inUse')}</Badge>}
              <Button variant="ghost" disabled={busy} onClick={() => { setRenaming(true); setAdding(false); setLabel(account.label) }}>{i18n.t('rename')}</Button>
              {!account.isDefault && <Button variant="outline" disabled={busy || account.state !== 'ready'} onClick={() => void mutate('set_default')}>{i18n.t('setDefault')}</Button>}
            </div>
            {renaming && <form className="space-y-3 max-w-lg" onSubmit={event => { event.preventDefault(); void mutate('rename_account') }}>
              <Label htmlFor="account-name">{i18n.t('accountName')}</Label><Input id="account-name" value={label} maxLength={100} disabled={busy} onChange={event => setLabel(event.target.value)} />
              <div className="flex gap-2"><Button type="submit" disabled={busy || !label.trim()}>{i18n.t('saveName')}</Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setRenaming(false)}>{i18n.t('cancel')}</Button></div>
            </form>}
            {account.identity && <p className="break-words">{account.identity}</p>}
            {!account.encryptionReady && <p role="status" className="text-sm text-muted-foreground">{i18n.t('keyUnavailable')}</p>}
            {account.agent === 'claude' && <p className="text-sm text-muted-foreground">{i18n.t('keyOnly')}</p>}
            {account.agent === 'codex' && !account.nativeLoginReady && <p className="text-sm text-muted-foreground">{i18n.t('nativeUnavailable')}</p>}
            {account.loginUnavailable && <p role="status" className="text-sm text-muted-foreground">{i18n.t('loginUnavailable')}</p>}
            {account.agent === 'codex' && account.state === 'signing_in' && <div className="space-y-3 border-b pb-4">
              {account.challenge ? <><p className="text-sm">{i18n.t('deviceInstructions')}</p>
                <code className="block text-xl font-semibold tracking-widest select-all">{account.challenge.code}</code>
                <a className="text-sm underline" href={account.challenge.url} target="_blank" rel="noopener noreferrer">{i18n.t('openLogin')}</a>
                <p className="text-xs text-muted-foreground">{i18n.t('deviceExpiry', { time: i18n.date(account.challenge.expiresAt, { hour: '2-digit', minute: '2-digit' }) })}</p>
              </> : <p role="status" className="text-sm">{i18n.t('waitingCode')}</p>}
              <Button variant="outline" disabled={busy} onClick={() => void mutate('cancel_login')}>{i18n.t('cancelLogin')}</Button>
            </div>}
            {account.state === 'stopping' && <p role="status" className="text-sm">{i18n.t('signOutPending')}</p>}
            {account.state === 'ready' && !account.executionReady && !claudeDisabled && <p role="status" className="text-sm text-muted-foreground">{i18n.t('executionUnavailable')}</p>}
            {editing ? <form className="space-y-3 max-w-lg" onSubmit={event => {event.preventDefault(); void mutate('configure_key')}}>
              <Label htmlFor="api-key">{i18n.t('apiKey')}</Label><Input id="api-key" type="password" autoComplete="off" value={key} onChange={event => setKey(event.target.value)} disabled={busy} />
              <p className="text-xs text-muted-foreground">{i18n.t('keyHint')}</p><div className="flex gap-2">
                <Button type="submit" disabled={busy || !key.trim()}>{i18n.t('save')}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { setKey('');setEditing(false) }}>{i18n.t('cancel')}</Button>
              </div></form> : <div className="flex flex-wrap gap-2">
                {account.agent === 'codex' && <Button disabled={!account.nativeLoginReady || busy || ['signing_in','stopping','ready'].includes(account.state)} onClick={() => void mutate('start_login')}>{i18n.t('native')}</Button>}
                <Button variant="outline" disabled={!account.encryptionReady || busy || ['signing_in','stopping'].includes(account.state)} onClick={() => setEditing(true)}>{i18n.t('configure')}</Button>
                {account.state === 'ready' && <Button variant="outline" disabled={busy} onClick={() => void mutate('sign_out')}>{i18n.t('signOut')}</Button>}</div>}
          </> : !result.meta.localManagement && selected.status.management ? <Button disabled={busy} onClick={() => void openManagement()}>{i18n.t('manage')}</Button> : !result.meta.localManagement ? <p className="text-sm text-muted-foreground">{i18n.t('sourceUnavailable')}</p> : null}
        </>}
      </section>
    </div>}
  </main>
}
createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><Accounts /></RemoteI18nProvider>)
