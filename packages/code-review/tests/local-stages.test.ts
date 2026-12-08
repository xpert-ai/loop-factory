import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { DataSource, EntitySchema, getMetadataArgsStorage, type EntitySchemaColumnOptions } from 'typeorm'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineEvidenceRuntimeCapability,
  type ProjectPipelineAssistantContext, type PluginContext } from '@xpert-ai/plugin-sdk'
import { Review } from '../src/entity.js'
import { Reviews } from '../src/backend.js'
import type { Repositories } from '../src/repositories.js'
import { ReviewPipelineBinding, ReviewPipelineEvidence } from '../src/pipeline/entity.js'
import { ReviewPipelineService } from '../src/pipeline/service.js'
import { LocalReviewStages } from '../src/pipeline/local-stages.js'
import { localStageRefs } from '../src/pipeline/local-stage-contract.js'
import { digest } from '../src/pipeline/contract.js'

// Exercise actual repositories/queries without requiring a separate Postgres installation.
// Production DDL remains tested by installation; only column storage types change here.
function sqliteEntity(target: typeof Review | typeof ReviewPipelineBinding | typeof ReviewPipelineEvidence) {
  const columns: Record<string, EntitySchemaColumnOptions> = {}
  for (const column of getMetadataArgsStorage().filterColumns(target)) {
    const options = column.options
    const type = options.type === 'jsonb' ? 'simple-json' : options.type === 'timestamptz' ? 'datetime' : options.type === 'uuid' ? 'varchar' : options.type
    columns[column.propertyName] = { ...options, type,
      ...(options.type === 'jsonb' && options.default !== undefined ? { default: JSON.stringify(options.default) } : {}),
      ...(column.mode === 'createDate' ? { createDate: true } : {}), ...(column.mode === 'updateDate' ? { updateDate: true } : {}) }
  }
  return new EntitySchema({ name: target.name, target, columns })
}

test('embedded Code Review shares immutable sources across role principals but fences Project and input identities', async t => {
  const db = await new DataSource({ type: 'sqljs', entities: [Review, ReviewPipelineBinding, ReviewPipelineEvidence].map(sqliteEntity), synchronize: true }).initialize()
  t.after(() => db.destroy())
  const actor = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }, projectId = randomUUID()
  let allowed = true
  const capabilities = new DefaultRuntimeCapabilityRegistry()
  capabilities.register(ProjectAccessRuntimeCapability, {
    assertEdit: async c => { if (!allowed || c.projectId !== projectId || c.actor.tenantId !== actor.tenantId || c.actor.organizationId !== actor.organizationId) throw Error('project_denied')
      return { projectId, role: 'editor', archived: false, canManage: false } },
    listReadable: async () => [], assertManage: async () => { throw Error('unused') }, assertAssistant: async () => { throw Error('unused') }
  })
  const records = db.getRepository(Review), reviews = new Reviews(records, {} as PluginContext, {} as Repositories, capabilities)
  const service = new ReviewPipelineService(db.getRepository(ReviewPipelineBinding), db.getRepository(ReviewPipelineEvidence), records, reviews, capabilities)
  const stages = new LocalReviewStages(records, service)
  const bundle = { requestId: randomUUID(), repository: 'candidate', title: 'Fixed local candidate', baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), instructions: '',
    files: [{ filename: 'app.ts', status: 'added', additions: 1, deletions: 0, patch: '@@ -0,0 +1 @@\n+export const x = 1' }],
    sources: [{ path: 'app.ts', base: null, head: 'export const x = 1' }] }
  const snapshot = { resolverRef: 'fixture.file@1', objectKey: randomUUID(), version: digest(bundle), digest: digest(bundle), schemaRef: localStageRefs.bundle, producerOperationId: randomUUID() }
  const c: ProjectPipelineAssistantContext = { actor, projectId, context: {}, parameters: {}, idempotencyKey: randomUUID(),
    subjects: [{ resolverRef: 'coding_project.file-requirement@1', objectKey: randomUUID(), version: '1', digest: 'c'.repeat(64) }],
    inputs: { snapshot: { kind: 'evidence', value: snapshot } },
    work: { instanceId: randomUUID(), runId: randomUUID(), roundId: randomUUID(), operationId: randomUUID(), nodeInstanceId: randomUUID(), inputDigest: 'd'.repeat(64), generation: 1 },
    executor: { userId: randomUUID(), xpertId: randomUUID(), workspaceId: randomUUID(), executionId: randomUUID(), conversationId: randomUUID(), publishedVersion: '1' } }
  capabilities.register(ProjectPipelineEvidenceRuntimeCapability, { read: async (context, ref) => {
    if (ref.objectKey === snapshot.objectKey) return bundle
    return service.read(context, ref)
  } })
  await stages.prepare(c, 'correctness')
  assert.equal(await stages.collect(c, 'correctness'), null)
  const second = { ...c, work: { ...c.work, operationId: randomUUID(), nodeInstanceId: randomUUID() },
    executor: { ...c.executor, userId: randomUUID(), xpertId: randomUUID(), executionId: randomUUID(), conversationId: randomUUID() } }
  const prepared = await stages.prepare(second, 'security')
  const scope = { ...actor, userId: second.executor.userId!, assistantId: second.executor.xpertId, workspaceId: second.executor.workspaceId }
  const selection = { configurable: { context: prepared.context } }
  assert.equal((await reviews.source(scope, selection, 'app.ts', 'head', 0, 10)).content, '1: export const x = 1')
  assert.equal(await db.getRepository(ReviewPipelineBinding).count(), 1)
  await records.update(c.work.operationId, { status: 'reviewed', summary: 'Correctness checked', findings: [] })
  await records.update(second.work.operationId, { status: 'reviewed', summary: 'Security checked', findings: [] })
  const first = await stages.collect(c, 'correctness'), next = await stages.collect(second, 'security')
  assert.ok(first && next)
  assert.deepEqual(await stages.collect(second, 'security'), next)
  const binding = await db.getRepository(ReviewPipelineBinding).findOneByOrFail({ projectId })
  const saved = await db.getRepository(ReviewPipelineEvidence).findOneByOrFail({ operationId: second.work.operationId })
  assert.equal(saved.userId, binding.userId)
  await assert.rejects(stages.collect({ ...second, executor: { ...second.executor, conversationId: randomUUID() } }, 'security'), /pipeline_operation_conflict/)
  const verify = { ...c, work: { ...c.work, operationId: randomUUID(), nodeInstanceId: randomUUID() },
    inputs: { ...c.inputs, candidates: { kind: 'evidence_collection' as const, value: [first.findings, next.findings] } } }
  await stages.prepare(verify, 'verify')
  await assert.rejects(stages.prepare({ ...verify, work: { ...verify.work, inputDigest: 'f'.repeat(64) } }, 'verify'), /stale_revision/)
  await assert.rejects(reviews.source({ ...scope, tenantId: randomUUID() }, selection, 'app.ts', 'head', 0, 10), /review_not_found/)
  allowed = false
  await assert.rejects(reviews.source(scope, selection, 'app.ts', 'head', 0, 10), /project_denied/)
})
