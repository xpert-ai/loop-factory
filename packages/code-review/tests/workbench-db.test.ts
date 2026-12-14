import 'reflect-metadata'
import { ReviewEventSubscription, ReviewEvents } from '../src/event-subscription.js'
import { WorkflowDiagnosis } from '../src/workflow-entity.js'
import { WorkflowDiagnostics } from '../src/workflow-diagnostics.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { DataSource, Table } from 'typeorm'
import {
  DefaultRuntimeCapabilityRegistry,
  ProjectAccessRuntimeCapability,
  type PluginContext,
  type ProjectHumanAccess
} from '@xpert-ai/plugin-sdk'
import { Review } from '../src/entity.js'
import { ReviewRepository, ReviewRun, ReviewDelivery } from '../src/automation-entities.js'
import { Reviews } from '../src/backend.js'
import { Repositories } from '../src/repositories.js'
import { Automation } from '../src/automation.js'
import type { ReviewWebhookInbox } from '../src/webhook-inbox.js'
import { ReviewWorkbench } from '../src/workbench.js'
import { workbenchQuerySchema } from '../src/workbench-contract.js'
import { defaultPolicy } from '../src/automation-contract.js'
import type { GitHubApp } from '../src/github-app.js'
import type { ReviewPipelineCatalog } from '../src/pipeline/catalog.js'
import type { ReviewPipelineAutomation } from '../src/pipeline/automation.js'
import type { Scope, Snapshot } from '../src/domain.js'
const url = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
if (url && !/^\/xpert_pipeline_test_[a-z0-9_]+$/.test(new URL(url).pathname))
  throw new Error('Dedicated pipeline test database required')
test(
  'workbench groups authorized root records with stable history, filters and scope isolation',
  { skip: !url },
  async (t) => {
    const schema = `code_review_workbench_${randomUUID().replaceAll('-', '')}`
    const db = new DataSource({
      type: 'postgres',
      url,
      schema,
      entities: [ReviewEventSubscription, WorkflowDiagnosis, Review, ReviewRepository, ReviewRun, ReviewDelivery],
      uuidExtension: 'pgcrypto',
      extra: { options: `-c search_path=${schema},public` }
    })
    await db.initialize()
    await db.query(`CREATE SCHEMA "${schema}"`)
    t.after(async () => {
      await db.query(`DROP SCHEMA "${schema}" CASCADE`)
      await db.destroy()
    })
    const qr = db.createQueryRunner()
    for (const entity of [Review, ReviewRepository, ReviewRun, ReviewDelivery])
      await qr.createTable(Table.create(db.getMetadata(entity), db.driver))
    await qr.release()
    const s: Scope = {
      tenantId: randomUUID(),
      organizationId: randomUUID(),
      userId: randomUUID(),
      assistantId: randomUUID(),
      workspaceId: randomUUID()
    }
    const projectId = randomUUID(),
      capability = new DefaultRuntimeCapabilityRegistry()
    let role: ProjectHumanAccess['role'] | undefined = 'owner'
    let archived = false
    capability.register(ProjectAccessRuntimeCapability, {
      async listReadable() {
        return role ? [{ projectId, role, canManage: role === 'owner' || role === 'manager', archived }] : []
      },
      async assertEdit() {
        return { projectId, role: 'owner', canManage: true, archived: false }
      },
      async assertManage(c) {
        return this.assertEdit(c)
      }
    })
    const events = new ReviewEvents(db.getRepository(ReviewEventSubscription), capability)
    const repositories = new Repositories(
      db.getRepository(ReviewRepository),
      {} as GitHubApp,
      {} as ReviewPipelineCatalog,
      capability,
      events
    )
    const reviews = new Reviews(db.getRepository(Review), {} as PluginContext, repositories, capability)
    const automation = new Automation(
      db.getRepository(ReviewRun),
      {} as ReviewWebhookInbox,
      repositories,
      reviews,
      capability,
      {} as ReviewPipelineAutomation,
      events,
      new WorkflowDiagnostics(db.getRepository(WorkflowDiagnosis), repositories, events, {} as PluginContext),
      { enqueue: async () => ({ jobId: 'fixture-job' }) } as never
    )
    const workbench = new ReviewWorkbench(reviews, automation),
      page = (input: Record<string, unknown> = {}, scope = s) =>
        workbench.page(scope, workbenchQuerySchema.parse(input))
    const policy = await db
      .getRepository(ReviewRepository)
      .save({
        ...s,
        installationId: '1',
        repositoryId: '1',
        owner: 'fixture',
        repository: 'repo',
        settings: defaultPolicy
      })
    const snapshot: Snapshot = {
      title: 'First snapshot',
      body: '',
      url: 'https://github.com/fixture/repo/pull/1',
      state: 'open',
      author: 'fixture',
      headSha: 'a'.repeat(40),
      baseSha: 'b'.repeat(40),
      files: [],
      comments: [],
      checks: [],
      warnings: [],
      fetchedAt: new Date().toISOString()
    }
    const manual = await db
      .getRepository(Review)
      .save({
        ...s,
        ref: { provider: 'github' as const, owner: 'fixture', repository: 'repo', number: 1 },
        snapshot,
        createdAt: new Date('2026-01-01'),
        pinned: true
      })
    await db
      .getRepository(Review)
      .save({ ...s, ref: manual.ref, snapshot, pipelineRootReviewId: randomUUID(), createdAt: new Date('2026-01-04') })
    const run = await db
      .getRepository(ReviewRun)
      .save({
        tenantId: s.tenantId,
        organizationId: s.organizationId,
        assistantId: s.assistantId,
        repositoryPolicyId: policy.id,
        operationKey: '1',
        number: 1,
        headSha: 'c'.repeat(40),
        title: 'Literal 100% review',
        trigger: 'opened',
        status: 'running',
        policyRevision: 1,
        settings: defaultPolicy,
        notBefore: new Date(),
        createdAt: new Date('2026-01-03')
      })
    const result = await page()
    assert.equal(result.total, 1)
    assert.equal(result.items[0].count, 2)
    assert.equal(result.items[0].id, run.id)
    assert.equal((await page({ history: result.items[0].key })).items.length, 2)
    assert.equal((await page({ recordId: manual.id })).items[0].id, manual.id)
    assert.equal((await page({ pinned: true })).total, 1)
    assert.equal((await page({ status: 'ready' })).total, 0, 'status applies to latest record, not stale history')
    assert.equal((await page({ search: '100%' })).total, 1)
    assert.equal((await page({ search: '100_' })).total, 0, 'wildcards are literal user input')
    assert.equal((await page({ search: "%' OR 1=1 --" })).total, 0)
    assert.equal((await page({ repository: 'FIXTURE/REPO' })).total, 1)
    assert.equal((await page({}, { ...s, userId: randomUUID() })).total, 0)
    assert.equal((await page({}, { ...s, tenantId: randomUUID() })).total, 0)
    assert.equal((await page({}, { ...s, organizationId: randomUUID() })).total, 0)
    assert.equal((await page({}, { ...s, assistantId: randomUUID() })).total, 0)
    // A lifecycle-only delivery may arrive after the actual run for the same head.
    const runs = db.getRepository(ReviewRun)
    const skip = (trigger: string, reason: string, headSha: string, createdAt: string) =>
      runs.save({ ...run, id: randomUUID(), operationKey: randomUUID(), trigger, reason, headSha,
        status: 'skipped', startedAt: null, createdAt: new Date(createdAt) })
    const draft = await skip('converted_to_draft', 'draft_pull_request', run.headSha, '2026-01-04')
    assert.equal((await page()).items[0].id, run.id)
    await runs.update(run.id, { status: 'published' })
    const closed = await skip('closed', 'pull_request_closed', run.headSha, '2026-01-05')
    assert.equal((await page({ status: 'published' })).items[0].id, run.id)
    assert.equal((await page({ status: 'skipped' })).total, 0)
    const history = await page({ history: result.items[0].key })
    assert.equal(history.total, 4)
    assert.deepEqual(history.items.slice(0, 2).map(item => item.id), [closed.id, draft.id])
    assert.deepEqual(history.items.map(item => item.eventOnly), [true, true, false, false])
    assert.equal((await page({ recordId: closed.id })).items[0].reason, 'pull_request_closed')
    // If a review actually started and the PR closed mid-review, keep its skipped outcome.
    await runs.update(run.id, { status: 'skipped', startedAt: run.createdAt, reason: 'pull_request_closed' })
    assert.equal((await page()).items[0].id, run.id)
    const nextHead = await skip('converted_to_draft', 'draft_pull_request', 'd'.repeat(40), '2026-01-06')
    assert.equal((await page()).items[0].id, nextHead.id, 'an older commit cannot represent the latest head')
    // Sharing a repository now must not reveal old private runs to a different user.
    const sharedSettings = {
      ...defaultPolicy,
      visibility: 'project' as const,
      pipeline: { projectId, bindingId: randomUUID() }
    }
    await db.getRepository(ReviewRepository).update(policy.id, { settings: sharedSettings })
    const other = { ...s, userId: randomUUID(), runtime: { projectId } }
    assert.equal((await page({}, other)).total, 0)
    await db
      .getRepository(ReviewRun)
      .save({
        ...run,
        id: randomUUID(),
        operationKey: 'shared',
        settings: sharedSettings,
        createdAt: new Date('2026-01-05')
      })
    const shared = await page({}, other)
    assert.equal(shared.total, 1)
    assert.equal(shared.items[0].count, 1)
    const local = await db.getRepository(Review).save({ ...s,
      ref: { provider: 'local_git', repository: 'test-local', bundleDigest: 'e'.repeat(64) },
      snapshot: { ...snapshot, title: 'Snapshot' }, pipelineProjectId: projectId })
    const managed = await page({ status: 'pipeline_managed' })
    assert.deepEqual(managed.items.map(row => row.reviewId), [local.id])
    assert.equal((await page({ recordId: local.id })).items[0].status, 'pipeline_managed')
    assert.equal((await page({ history: managed.items[0].key })).items[0].status, 'pipeline_managed')
    assert.equal((await page({ recordId: local.id }, other)).total, 0)
    assert.equal((await page({ search: 'test-local' })).items[0].reviewId, local.id)

    await t.test('project lists and history recheck edit access for shared reviews and their original author', async () => {
      await db.getRepository(Review).update(local.id, { projectShared: true, summary: 'Verified project result' })
      const reader = { ...s, userId: other.userId }
      const visible = async (actor: Scope, expected: boolean) => {
        const list = await reviews.list(actor)
        const row = list.items.find(item => item.id === local.id)
        assert.equal(!!row, expected)
        if (expected) assert.equal(row?.summary, 'Verified project result')
        assert.equal((await page({ search: 'test-local' }, actor)).total, Number(expected))
        assert.equal((await page({ recordId: local.id }, actor)).total, Number(expected))
        assert.equal((await page({ history: managed.items[0].key }, actor)).total, Number(expected))
      }
      for (const allowed of ['owner', 'manager', 'editor', 'assistant'] as const) {
        role = allowed
        await visible(reader, true)
      }
      role = 'member'
      await visible(reader, false)
      await visible(s, false)
      role = 'editor'
      await visible(reader, true)
      archived = true
      await visible(reader, false)
      archived = false
      role = undefined
      await visible(reader, false)
      await visible(s, false)
      assert((await reviews.list(s)).items.some(item => item.id === manual.id))
    })
  }
)
