import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { WORKBENCH_PROJECT_PIPELINES_TARGET } from '@xpert-ai/contracts'

// Exercise the bundled iframe and its host messages without an account or a live project.
test('local review deep links reveal the selected report, preserve list state and target the original verifier', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 690, height: 840 } })
  page.setDefaultTimeout(6000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const id = randomUUID(), projectId = randomUUID(), headSha = 'a'.repeat(40)
  const pipeline = { instanceId: randomUUID(), roundId: randomUUID(), nodeId: randomUUID(), historical: true }
  const ref = { provider: 'local_git', repository: 'fixture', bundleDigest: 'b'.repeat(64) }
  const createdAt = new Date().toISOString()
  const entry = { id, key: 'local_git:' + id, reviewId: id, title: 'Fixed candidate', ref, headSha,
    source: 'local_git', status: 'pipeline_managed', trigger: 'manual', createdAt, updatedAt: createdAt,
    projectId, runId: null, roundId: null, instanceId: null, reason: null, publicationUrl: null, count: 1, pinned: false }
  const detail = { id, revision: 1, ref, pipelineProjectId: projectId, status: 'reviewed', access: 'public',
    viewed: [], errorCode: null, submissionUrl: null, pinned: false, reportPipeline: pipeline, summary: 'Verified issue',
    findings: [{ priority: 'P1', title: 'Wrong sign', body: 'Test finding', path: 'app.js', line: 1, side: 'RIGHT' }],
    snapshot: { title: entry.title, state: 'snapshot', url: '', author: '', body: null, headSha, baseSha: 'b'.repeat(40),
      files: [{ filename: 'app.js', status: 'added', additions: 1, deletions: 0, patch: '@@ -0,0 +1 @@\n+return a + b' }],
      comments: [], checks: [], warnings: ['local_git_snapshot_no_remote_checks'], fetchedAt: entry.createdAt } }
  const bundle = new URL('../dist/remote-components/code-review/', import.meta.url)
  const target = Promise.withResolvers<unknown>()
  let available = true
  await page.exposeFunction('reviewRequest', (message: { type: string; query?: { selectionId?: string }; payload?: { target?: string } }) => {
    if (message.type === 'requestData') {
      const item = available ? detail : { ...detail, reportPipeline: undefined, reportUnavailable: true, summary: '', findings: [] }
      return { type: 'data', data: message.query?.selectionId === id ? { items: [], meta: { detail: item } }
        : { items: [entry], page: 1, total: 1, pageSize: 20, repositories: [] } }
    }
    if (message.payload?.target === WORKBENCH_PROJECT_PIPELINES_TARGET) target.resolve(message.payload)
    if (message.type === 'executeAction') errors.push('Unexpected action')
    return { type: 'clientCommandResult', result: { success: true } }
  })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'http://review.test') return route.abort()
    if (url.pathname === '/app.js' || url.pathname === '/app.css') return route.fulfill({
      contentType: url.pathname.endsWith('js') ? 'text/javascript' : 'text/css',
      body: await readFile(new URL(url.pathname.slice(1), bundle))
    })
    if (url.pathname === '/frame') return route.fulfill({ contentType: 'text/html',
      body: '<link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>' })
    return route.fulfill({ contentType: 'text/html', body: `<script>
      addEventListener('message', async event => {
        const m = event.data
        if (m.channel !== 'xpertai.remote_component' || event.source !== frames[0]) return
        const envelope = { channel: m.channel, protocolVersion: 1, instanceId: 'host', scopeRevision: 1, requestId: m.requestId }
        const response = m.type === 'ready' ? { type: 'init', manifest: { key: 'code_review.workspace' },
          locale: 'en-US', initialQuery: { selectionId: '${id}', parameters: { tab: 'summary' } } }
          : m.requestId ? await window.reviewRequest(m) : null
        if (response) event.source.postMessage({ ...envelope, ...response }, location.origin)
      })
    </script><iframe style="width:660px;height:810px" src="/frame"></iframe>` })
  })
  await page.goto('http://review.test/')
  const frame = page.frameLocator('iframe')
  const button = (name: string) => frame.getByRole('button', { name, exact: true })
  await frame.getByText('Historical report', { exact: true }).waitFor()
  await frame.getByText('Verified issue', { exact: true }).waitFor()
  await button('Show review list').click()
  await button('Reload').click()
  await frame.getByRole('heading', { name: 'Review list' }).waitFor()
  await frame.getByRole('button', { name: /Fixed candidate/ }).click()
  await button('Review findings (1)').click()
  await button('app.js:1 (RIGHT)').click()
  await frame.getByRole('cell', { name: '+return a + b', exact: true }).waitFor()
  await button('Checks').click()
  await frame.getByText('This local snapshot does not include GitHub checks.').waitFor()
  await button('Open review pipeline').click()
  assert.deepEqual(await target.promise, { target: WORKBENCH_PROJECT_PIPELINES_TARGET, projectId,
    pipelineInstanceId: pipeline.instanceId, pipelineRoundId: pipeline.roundId, pipelineNodeId: pipeline.nodeId })
  available = false
  await button('Summary').click()
  await button('Reload').click()
  await frame.getByText(/The pipeline report is unavailable/).waitFor()
  assert.equal(await frame.getByText('Verified issue', { exact: true }).count(), 0)
  assert.equal(await frame.getByText('Historical report', { exact: true }).count(), 0)
  assert.deepEqual(errors, [])
})
