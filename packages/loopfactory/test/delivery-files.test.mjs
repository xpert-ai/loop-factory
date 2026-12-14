import 'reflect-metadata'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { FileDeliveryView, DELIVERY_VIEW, DELIVERY_VIEW_KEY } from '../modules/coding-project/dist/src/file-delivery/delivery-view.js'

test('installed delivery view verifies same-name files across pages and clears stale files', { timeout: 25000 }, async t => {
  const id = randomUUID(), host = { hostType: 'agent', runtimeScope: { projectId: randomUUID() } }
  const view = new FileDeliveryView()
  const [manifest] = view.getViewManifests(host, 'agent.workbench')
  assert.equal(manifest.view.type, 'remote_component')
  const { html } = await view.getRemoteComponentEntry(host, DELIVERY_VIEW, manifest.view.component)
  const fileName = '交付檔案 v1.bin'
  const contents = [Buffer.alloc(0), Buffer.from([0, 127, 128, 255])]
  const files = contents.map((bytes, i) => ({
    path: `files/part-${i + 1}/${fileName}`, targetId: id + ':' + i, kind: 'package',
    bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')
  }))
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 376, height: 650 } })
  page.setDefaultTimeout(5000)
  const errors = [], downloads = [], calls = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('download', file => downloads.push(file.suggestedFilename()))
  let mode = 'normal'
  const late = Promise.withResolvers(), waiting = Promise.withResolvers()
  await page.exposeFunction('respond', async m => {
    calls.push(m)
    if (m.type === 'requestData') {
      if (mode === 'denied') return { type: 'error', message: 'private host diagnostics' }
      const n = m.query.page
      return { type: 'data', data: { total: files.length, page: n, pageSize: 1,
        meta: { operationId: mode === 'wrong' ? randomUUID() : id, acceptance: 'agent-report-only', summary: 'Fixture summary' },
        items: [files[n - 1]] } }
    }
    if (m.type !== 'requestFileAccess') return { type: 'error' }
    if (mode === 'pending') { waiting.resolve(); await late.promise }
    if (mode === 'missing') return { type: 'error', message: 'private host diagnostics' }
    const bytes = contents[files.findIndex(file => file.targetId === m.targetId)]
    if (!bytes) return { type: 'error' }
    const payload = mode === 'changed' ? Buffer.alloc(bytes.length) : mode === 'truncated' ? bytes.subarray(1) : bytes
    return { type: 'fileAccessResult', result: { fileName,
      url: 'data:application/octet-stream;base64,' + payload.toString('base64') } }
  })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'https://delivery.test') return route.abort()
    if (url.pathname === '/frame') return route.fulfill({ contentType: 'text/html', body: html })
    return route.fulfill({ contentType: 'text/html', body: `<script>
      const envelope = { channel: 'xpertai.remote_component', protocolVersion: 1, instanceId: 'fixture', scopeRevision: 1 }
      window.send = data => frames[0].postMessage({ ...envelope, ...data }, '*')
      window.init = locale => send({ type: 'init', locale, initialQuery: { selectionId: '${id}' },
        manifest: { key: '${DELIVERY_VIEW_KEY}' }, theme: { mode: 'dark', density: 'compact' } })
      window.addEventListener('message', async event => {
        const m = event.data
        if (m.channel !== envelope.channel || event.source !== frames[0]) return
        if (m.type === 'ready' && envelope.scopeRevision === 1) init('en-US')
        if (m.requestId) send({ requestId: m.requestId, scopeRevision: m.scopeRevision, ...await window.respond(m) })
      })
    </script><iframe sandbox="allow-scripts allow-downloads" width="346" height="610" src="/frame"></iframe>` })
  })
  await page.goto('https://delivery.test/')
  const frame = page.frameLocator('iframe')
  const button = name => frame.getByRole('button', { name, exact: true })
  const status = frame.getByRole('status')
  const [empty] = await Promise.all([page.waitForEvent('download'), button('Download ' + files[0].path).click()])
  assert.deepEqual(await readFile(await empty.path()), contents[0])
  assert.equal(calls.at(-1).targetId, id + ':0')
  assert.deepEqual(downloads, [fileName])
  await status.filter({ hasText: /Check your downloads/ }).waitFor()
  await button('Next').click()
  const save = button('Download ' + files[1].path)
  await save.waitFor()
  assert.equal(await status.count(), 0)
  await frame.getByText('SHA-256', { exact: true }).click()
  await frame.getByText(files[1].sha256).waitFor()
  assert.equal(await frame.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth), true)
  mode = 'changed'
  await save.click()
  const alert = frame.getByRole('alert')
  await alert.filter({ hasText: /does not match the delivery receipt/ }).waitFor()
  assert.equal(await status.count(), 0)
  await page.evaluate(() => window.init('zh-Hans'))
  await alert.filter({ hasText: /文件与交付回执不符，未保存/ }).waitFor()
  await page.evaluate(() => window.init('zh-TW'))
  await alert.filter({ hasText: /檔案與交付回執不符，未儲存/ }).waitFor()
  mode = 'missing'
  const retry = button('下載 ' + files[1].path)
  await retry.click()
  await alert.filter({ hasText: /下載失敗/ }).waitFor()
  assert.equal(await frame.getByText('private host diagnostics').count(), 0)
  mode = 'truncated'
  await retry.click()
  await alert.filter({ hasText: /未儲存/ }).waitFor()
  await page.evaluate(() => window.init('en'))
  assert.deepEqual(downloads, [fileName])
  mode = 'normal'
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()])
  assert.deepEqual(await readFile(await file.path()), contents[1])
  assert.deepEqual(downloads, [fileName, fileName])
  assert.equal(calls.at(-1).targetId, id + ':1')
  assert.equal(calls.at(-1).fileKey, 'delivery-file')
  assert.equal(calls.at(-1).purpose, 'download')
  await status.filter({ hasText: /If the download was canceled, try again/ }).waitFor()
  assert.equal(await save.isEnabled(), true)
  assert.equal(await alert.count(), 0)
  await page.evaluate(() => window.init('zh-Hans'))
  await button('下载 ' + files[1].path).waitFor()
  await status.filter({ hasText: /请查看下载记录.*取消.*重试/ }).waitFor()
  await page.evaluate(() => window.init('zh-TW'))
  await retry.waitFor()
  await status.filter({ hasText: /請查看下載記錄.*取消.*重試/ }).waitFor()
  assert.deepEqual(calls.filter(m => m.type === 'requestData').map(m => m.query), [{ selectionId: id, page: 1 }, { selectionId: id, page: 2 }])
  for (mode of ['wrong', 'denied']) {
    await button('重新整理').click()
    await frame.getByText(/暫時無法讀取檔案/).waitFor()
    assert.equal(await status.count(), 0)
    assert.equal(await frame.getByText(fileName).count(), 0)
    assert.equal(await frame.getByText('private host diagnostics').count(), 0)
  }
  mode = 'pending'
  await button('重新整理').click()
  await retry.click()
  await waiting.promise
  await page.evaluate(() => {
    window.send({ type: 'hostEvent', event: { type: 'view.context.changed', data: { revision: 2, runtimeScope: {} } } })
    envelope.scopeRevision = 2
  })
  await frame.locator('main').waitFor({ state: 'detached' })
  late.resolve()
  await page.evaluate(() => window.send({ type: 'init', locale: 'en', initialQuery: {} }))
  await frame.getByText('Open a delivery card to view its files.').waitFor()
  assert.deepEqual(downloads, [fileName, fileName])
  assert.deepEqual(errors, [])
})
