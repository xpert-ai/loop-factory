import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { DataSource, EntitySchema, getMetadataArgsStorage, type EntitySchemaColumnOptions } from 'typeorm'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineEvidenceRuntimeCapability, ProjectPipelinesRuntimeCapability,
  type ProjectPipelineAssistantContext, type PluginContext } from '@xpert-ai/plugin-sdk'
import { Review } from '../src/entity.js'
import { Reviews } from '../src/backend.js'
import type { Repositories } from '../src/repositories.js'
import { ReviewPipelineBinding, ReviewPipelineEvidence } from '../src/pipeline/entity.js'
import { ReviewPipelineService } from '../src/pipeline/service.js'
import { LocalCorrectnessStage, LocalReviewStages, LocalSecurityStage, LocalVerificationStage } from '../src/pipeline/local-stages.js'
import { localStageRefs } from '../src/pipeline/local-stage-contract.js'
import { digest, evidenceId } from '../src/pipeline/contract.js'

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
  const correctness = new LocalCorrectnessStage(stages), security = new LocalSecurityStage(stages)
  const verification = new LocalVerificationStage(stages)
  await stages.prepare(c, 'correctness')
  assert.equal(await correctness.reconcile(c), null)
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
  const first = await correctness.reconcile(c), next = await security.reconcile(second)
  assert.deepEqual(await correctness.reconcile(c), first)
  await assert.rejects(security.reconcile(c), /stale_revision/)
  await assert.rejects(security.reconcile({ ...second, projectId: randomUUID() }), /project_denied/)
  assert.ok(first && next)
  assert.deepEqual(await stages.collect(second, 'security'), next)
  const binding = await db.getRepository(ReviewPipelineBinding).findOneByOrFail({ projectId })
  const saved = await db.getRepository(ReviewPipelineEvidence).findOneByOrFail({ operationId: second.work.operationId })
  assert.equal(saved.userId, binding.userId)
  await assert.rejects(stages.collect({ ...second, executor: { ...second.executor, conversationId: randomUUID() } }, 'security'), /pipeline_operation_conflict/)
  const verify = { ...c, work: { ...c.work, operationId: randomUUID(), nodeInstanceId: randomUUID() },
    inputs: { ...c.inputs, candidates: { kind: 'evidence_collection' as const, value: [first.findings, next.findings] } } }
  await stages.prepare(verify, 'verify')
  assert.equal(await verification.reconcile(verify), null)
  await records.update(verify.work.operationId, { status: 'reviewed', summary: 'Independent report', findings: [] })
  const confirmed = await verification.reconcile(verify)
  assert.ok(confirmed)
  assert.deepEqual(await verification.reconcile(verify), confirmed)
  await assert.rejects(verification.reconcile({ ...verify, inputs: { ...verify.inputs,
    candidates: { kind: 'evidence_collection', value: [next.findings, first.findings] } } }), /stale_revision/)
  assert.equal(await db.getRepository(ReviewPipelineEvidence).count(), 3)
  await assert.rejects(stages.prepare({ ...verify, work: { ...verify.work, inputDigest: 'f'.repeat(64) } }, 'verify'), /stale_revision/)
  await assert.rejects(reviews.source({ ...scope, tenantId: randomUUID() }, selection, 'app.ts', 'head', 0, 10), /review_not_found/)
  const root = await reviews.get(scope, binding.id)
  const state = { lifecycle: 'completed', freshness: 'current', applicability: 'selected' }
  const input = { id: randomUUID(), projection: { nodeKey: 'sealed', state: { ...state }, evidence: [snapshot] } }
  const node = { id: verify.work.nodeInstanceId, projection: { nodeKey: 'independent', state: { ...state },
    evidence: [first.findings] } }
  const graph = { projectId, instance: { id: c.work.instanceId }, runId: c.work.runId, roundId: c.work.roundId,
    historical: false, round: { inputDigest: c.work.inputDigest, generation: 1 }, nodes: [input, node],
    definition: { executionAuthority: 'platform', nodes: [
      { kind: 'work', key: 'sealed', outputPorts: { bundle: localStageRefs.bundle } },
      { kind: 'work', key: 'check', operationRef: 'other.verify@1' },
      { kind: 'work', key: 'independent', operationRef: localStageRefs.verify,
        inputBindings: { snapshot: { from: 'node_output', nodeKey: 'sealed', port: 'bundle' } } }
    ] } }
  capabilities.register(ProjectPipelinesRuntimeCapability.id, {
    graph: async (_context: unknown, instanceId: string, query: { roundId?: string }) => {
      assert.equal(instanceId, c.work.instanceId)
      assert.equal(query.roundId, c.work.roundId)
      return graph
    }
  })
  const report = () => service.finalReport(scope, root)
  assert.equal(root.id, evidenceId(c.work.roundId, snapshot.digest))
  await records.update(verify.work.operationId, { status: 'reviewed', summary: 'Independent report', findings: [] })
  const completed = await stages.collect(verify, 'verify')
  assert.ok(completed)
  node.projection.evidence = [completed.findings]
  await t.test('displays the accepted embedded verifier with its exact pipeline target', async () => {
    const result = await report()
    assert.equal(result?.summary, 'Independent report')
    assert.deepEqual(result?.pipeline, { instanceId: c.work.instanceId, roundId: c.work.roundId,
      nodeId: verify.work.nodeInstanceId, historical: false })
    assert.equal((await reviews.get(scope, binding.id)).status, 'ready')
  })
  await t.test('does not display candidate findings, unselected, stale or unfinished verification', async () => {
    node.projection.evidence = [first.findings]
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    node.projection.evidence = [completed.findings]
    for (const override of [{ applicability: 'excluded' }, { lifecycle: 'active' }, { freshness: 'superseded' }]) {
      node.projection.state = { ...state, ...override }
      assert.equal(await report(), null)
    }
    node.projection.state = { ...state }
  })
  await t.test('keeps earlier reports on their own round and checks the input bundle and operation', async () => {
    graph.historical = true
    input.projection.state.freshness = node.projection.state.freshness = 'superseded'
    assert.equal((await report())?.pipeline.historical, true)
    input.projection.evidence = [{ ...snapshot, digest: '0'.repeat(64) }]
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    input.projection.evidence = [snapshot]
    node.id = randomUUID()
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    node.id = verify.work.nodeInstanceId
    graph.roundId = randomUUID()
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    graph.roundId = c.work.roundId
    graph.round.generation++
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    graph.round.generation--
    await records.update(second.work.operationId, { pipelineInput: { ...second.work, roundId: randomUUID() } })
    await assert.rejects(report(), /pipeline_evidence_unavailable/)
    await records.update(second.work.operationId, { pipelineInput: second.work })
  })
  allowed = false
  await assert.rejects(report(), /project_denied/)
  await assert.rejects(reviews.source(scope, selection, 'app.ts', 'head', 0, 10), /project_denied/)
})
