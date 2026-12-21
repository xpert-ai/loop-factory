import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { connect } from '@xpert-ai/plugin-sdk/remote-component'
import { Button } from '@xpert-ai/plugin-shadcn-ui'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { installShadcnThemeVars } from '@xpert-ai/plugin-shadcn-ui/theme'
import { Archive, FileCode2, FileText, FlaskConical, Download, RefreshCw } from 'lucide-react'
import { DeliveryMismatch, download, loadPage, type DeliveryPage } from './download'
import { i18n } from './i18n'

const icons = { archive: Archive, package: Archive, report: FileText, source: FileCode2, test: FlaskConical }
const { t } = i18n

function FileRow({ file }: { file: DeliveryPage['items'][number] }) {
  const Icon = icons[file.kind]
  const [state, setState] = useState<'idle' | 'pending' | 'requested' | 'failed' | 'mismatch'>('idle')
  const active = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => active.current?.abort(), [])
  async function save() {
    if (active.current) return
    const current = active.current = new AbortController()
    setState('pending')
    try {
      await download(file, current.signal)
      if (!current.signal.aborted) setState('requested')
    } catch (error) {
      if (!current.signal.aborted) setState(error instanceof DeliveryMismatch ? 'mismatch' : 'failed')
    } finally {
      active.current = null
    }
  }
  return <li className="flex items-start gap-3 py-3">
    <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
    <div className="min-w-0 flex-1">
      <p className="font-medium [overflow-wrap:anywhere]">{file.path}</p>
      <p className="text-xs text-muted-foreground">{t(file.kind)} · {t('bytes', { size: file.bytes })}</p>
      <details className="mt-1 text-xs text-muted-foreground">
        <summary className="cursor-pointer">SHA-256</summary>
        <code className="break-all select-all">{file.sha256}</code>
      </details>
      {state === 'requested' && <p role="status" className="mt-1 text-muted-foreground">{t(state)}</p>}
      {(state === 'failed' || state === 'mismatch') && <p role="alert" className="mt-1 text-destructive">{t(state)}</p>}
    </div>
    <Button type="button" variant="outline" size="sm" disabled={state === 'pending'}
      aria-label={t('download') + ' ' + file.path} onClick={save}>
      <Download aria-hidden />{state === 'pending' ? t('downloading') : t('download')}
    </Button>
  </li>
}

function Delivery({ id }: { id?: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<DeliveryPage | 'loading' | 'unavailable'>('loading')
  const loading = !!id && result === 'loading'
  const value = typeof result === 'object' ? result : null
  const pages = value ? Math.ceil(value.total / value.pageSize) : 0
  useEffect(() => {
    if (!id) return
    let current = true
    loadPage(id, page).then(data => { if (current) setResult(data) },
      () => { if (current) setResult('unavailable') })
    return () => { current = false }
  }, [id, page, revision])
  function refresh(next: number) {
    setResult('loading')
    setPage(next)
    setRevision(v => v + 1)
  }
  return <main className="mx-auto h-full min-h-0 w-full min-w-0 max-w-3xl overflow-auto p-4 text-sm" aria-busy={loading}>
    <header className="flex flex-wrap items-center gap-3 border-b pb-3">
      <h1 className="text-lg font-semibold">{t('title')}</h1>
      {value && <span className="text-muted-foreground">{value.total === 1 ? t('one') : t('count', { count: value.total })}</span>}
      {id && <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={loading} onClick={() => refresh(page)}>
        <RefreshCw aria-hidden />{t('refresh')}
      </Button>}
    </header>
    {!id ? <p className="py-4">{t('missing')}</p> : loading ? <p role="status" className="py-4">{t('loading')}</p> :
      !value ? <p role="alert" className="py-4 text-destructive">{t('unavailable')}</p> : <>
        <p className="pt-3 text-muted-foreground">{t('acceptance')}</p>
        <details className="border-b py-3">
          <summary className="cursor-pointer font-medium">{t('summary')}</summary>
          <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{value.meta.summary}</p>
        </details>
        <ul className="divide-y">{value.items.map(file => <FileRow key={file.targetId} file={file} />)}</ul>
        {pages > 1 && <nav className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => refresh(page - 1)}>{t('previous')}</Button>
          <span>{t('page', { page, pages })}</span>
          <Button size="sm" variant="outline" disabled={page === pages} onClick={() => refresh(page + 1)}>{t('next')}</Button>
        </nav>}
      </>}
  </main>
}

function App() {
  useRemoteLocale(i18n)
  const [selection, setSelection] = useState<{ id?: string; revision: number } | null>(null)
  const revision = useRef(0)
  useEffect(() => connect((host, changed) => {
    i18n.setLocale(host.locale)
    installShadcnThemeVars({ density: host.theme?.density ?? 'default' })
    if (changed || host.initialQuery) setSelection({ id: host.initialQuery?.selectionId, revision: ++revision.current })
  }, () => setSelection(null)), [])
  return selection && <Delivery key={selection.revision} id={selection.id} />
}

createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><App /></RemoteI18nProvider>)
