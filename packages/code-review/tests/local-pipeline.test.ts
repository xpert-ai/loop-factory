import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { DataSource, Table } from 'typeorm'
import { checkProjectPipelineConfiguration, type ProjectPipelineGraph, type ProjectPipelineEvidenceRef } from '@xpert-ai/contracts'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectPipelineEvidenceRuntimeCapability, ProjectPipelinesRuntimeCapability,
  type ProjectPipelineOperationContext, type PluginContext } from '@xpert-ai/plugin-sdk'
import { ReviewView } from '../src/view.js'
import { VIEW } from '../src/domain.js'
import { Review } from '../src/entity.js'
import { Reviews } from '../src/backend.js'
import type { Repositories } from '../src/repositories.js'
import { localGitImportSchema } from '../src/local-git.js'
import { ReviewPipelineBinding, ReviewPipelineEvidence, ReviewPipelineDelivery } from '../src/pipeline/entity.js'
import { ReviewPipelineService } from '../src/pipeline/service.js'
import { ReviewPipelineOperations } from '../src/pipeline/operations.js'
import { localReviewPipelineConfiguration, reviewPipelineDescriptors } from '../src/pipeline/configuration.js'
import { digest, refs } from '../src/pipeline/contract.js'

const bundle = () => ({ requestId: randomUUID(), repository: 'code-review', title: 'Local Git acceptance',
  baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), instructions: '',
  files: [{ filename: 'src/example.ts', status: 'modified', additions: 1, deletions: 1, patch: '@@ -1 +1 @@\n-old\n+new' }],
  sources: [{ path: 'src/example.ts', base: 'old', head: 'new' }] })
test('local import rejects traversal, duplicate paths, unrelated source files and unexpected properties', () => {
  localGitImportSchema.parse(bundle())
  for (const filename of ['/etc/passwd', '../secret', '.git/config', 'src\\secret', 'src//file'])
    assert.equal(localGitImportSchema.safeParse({ ...bundle(), files: [{ ...bundle().files[0], filename }] }).success, false)
  assert.equal(localGitImportSchema.safeParse({ ...bundle(), files: [...bundle().files, ...bundle().files] }).success, false)
  assert.equal(localGitImportSchema.safeParse({ ...bundle(), sources: [{ path: 'other.ts', base: null, head: 'secret' }] }).success, false)
  assert.equal(localGitImportSchema.safeParse({ ...bundle(), repositoryPath: '/server/path' }).success, false)
})
test('local configuration uses only platform delivery and an explicit no-checks default', () => {
  const c = localReviewPipelineConfiguration()
  assert.deepEqual(checkProjectPipelineConfiguration(c, [...reviewPipelineDescriptors,
    { kind: 'completion', ref: 'platform.output-validated@1' }, { kind: 'schema', ref: 'platform.human-decision@1' }]).issues, [])
  assert.equal(c.binding.parameters?.requireChecks, false)
  assert.equal(c.template.subjectResolverRef, refs.localSubject)
  assert.equal(c.template.executionAuthority, 'platform')
  if (c.template.executionAuthority !== 'platform') throw new Error('Expected managed template')
  assert.ok(c.template.nodes.some(node => node.kind === 'work' && node.operationRef === refs.archive))
  assert.ok(!c.template.nodes.some(node => node.kind === 'work' && node.operationRef === refs.publish))
})
const url = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
if (url && !/^\/xpert_pipeline_test_[a-z0-9_]+$/.test(new URL(url).pathname)) throw new Error('Dedicated pipeline test database required')
test('local Git review import, scope, source access and approved atomic archive', { skip: !url }, async t => {
  const schema = `code_review_local_${randomUUID().replaceAll('-', '')}`
  const entities = [Review, ReviewPipelineBinding, ReviewPipelineEvidence, ReviewPipelineDelivery]
  const db = new DataSource({ type: 'postgres', url, schema, entities })
  await db.initialize()
  t.after(async () => { await db.query(`DROP SCHEMA "${schema}" CASCADE`); await db.destroy() })
  const runner = db.createQueryRunner()
  await runner.createSchema(schema, true)
  for (const entity of entities) await runner.createTable(Table.create(db.getMetadata(entity), db.driver), false, false, false)
  await runner.release()
  const s = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID(), assistantId: randomUUID(), workspaceId: randomUUID() }
  const capabilities = new DefaultRuntimeCapabilityRegistry(), projectId = randomUUID(), managerId = randomUUID()
  let managed = true
  capabilities.register(ProjectAccessRuntimeCapability, { listReadable: async () => [],
    async assertEdit(c) { assert.equal(c.actor.userId, s.userId); assert.equal(c.projectId, projectId); return { projectId, role: 'owner', archived: false, canManage: true } },
    async assertManage(c) {
      assert.equal(c.actor.userId, managerId)
      if (!managed) throw new Error('manager_access_revoked')
      return this.assertEdit({ ...c, actor: { ...c.actor, userId: s.userId } })
    } })
  const reviews = new Reviews(db.getRepository(Review), {} as PluginContext, {} as Repositories, capabilities)
  reviews.github = async () => { throw new Error('Local review must never contact GitHub') }
  const service = new ReviewPipelineService(db.getRepository(ReviewPipelineBinding), db.getRepository(ReviewPipelineEvidence), db.getRepository(Review), reviews, capabilities)
  const ops = new ReviewPipelineOperations(service, reviews, db.getRepository(ReviewPipelineDelivery), capabilities)
  const input = bundle(), root = await reviews.importLocal(s, input)
  assert.equal((await reviews.importLocal(s, input)).id, root.id)
  await assert.rejects(reviews.importLocal(s, { ...input, title: 'changed' }), /local_import_conflict/)
  await assert.rejects(reviews.get({ ...s, userId: randomUUID() }, root.id), /review_not_found/)
  assert.equal((await reviews.get(s, root.id)).localSources, undefined)
  const selection = { configurable: { context: { codeReview: { reviewId: root.id, headSha: input.headSha } } } }
  assert.equal((await reviews.source(s, selection, 'src/example.ts', 'head', 0, 10)).content, '1: new')
  await assert.rejects(reviews.source(s, selection, '../secret', 'head', 0, 10), /local_source_unavailable/)
  await assert.rejects(reviews.submit(s, { id: root.id, revision: root.revision, headSha: input.headSha, confirmed: true, event: 'COMMENT', body: 'no', findings: [] }), /local_review_has_no_remote_delivery/)
  const instanceId = randomUUID()
  await db.getRepository(ReviewPipelineBinding).save({ ...s, id: root.id, currentReviewId: root.id, projectId, instanceId })
  await db.getRepository(Review).update(root.id, { pipelineProjectId: projectId })
  const actor = { tenantId: s.tenantId, organizationId: s.organizationId, userId: s.userId }
  const subject = await service.subject({ actor, projectId }, root.id)
  assert.equal(subject.resolverRef, refs.localSubject)
  const operationId = randomUUID(), inputDigest = digest([subject])
  const c: ProjectPipelineOperationContext = { context: root.id, actor, projectId, idempotencyKey: operationId, subjects: [subject], parameters: {
    requireChecks: false, requiredChecks: [], blockingPriorities: ['P0'] }, inputs: {}, work: { instanceId, runId: randomUUID(),
    roundId: randomUUID(), nodeInstanceId: randomUUID(), operationId, inputDigest, generation: 1 } }
  const checked = await ops.checks(c)
  assert.equal(checked.status, 'succeeded')
  if (checked.status !== 'succeeded') throw new Error('Missing check result')
  assert.equal((await service.read(c, checked.outputs.checks)).state, 'not_required')
  const snapshot = (await service.prepare({ ...c, work: { ...c.work, operationId: randomUUID() } })).outputs.snapshot
  const verifyId = randomUUID(), gateId = randomUUID(), archiveId = randomUUID()
  const report = { reviewId: verifyId, headSha: input.headSha, pass: 'verify' as const, inputDigest, summary: 'Verified local change', findings: [] }
  const findings = await service.write({ ...c, work: { ...c.work, operationId: verifyId } }, 'findings', refs.findings, report)
  const archive = { ...c, work: { ...c.work, operationId: archiveId, nodeInstanceId: randomUUID() },
    idempotencyKey: archiveId, inputs: { findings: { kind: 'evidence' as const, value: findings } } }
  const decision = { id: randomUUID(), operationId: randomUUID(), nodeInstanceId: gateId, roundId: c.work.roundId,
    kind: 'human', policyRef: refs.approval, outcome: 'accepted', actorId: managerId, inputDigest, generation: 1, evidence: [findings] }
  let observed = decision
  capabilities.register(ProjectPipelineEvidenceRuntimeCapability, { read: async () => observed })
  const approved = () => ({ ...archive, inputs: { ...archive.inputs, approval: { kind: 'evidence' as const, value: {
    resolverRef: 'platform.pipeline-decision@1', schemaRef: 'platform.human-decision@1', objectKey: observed.id,
    version: String(observed.generation), digest: digest(observed), producerOperationId: observed.operationId } } } })
  const node = (nodeKey: string, evidence: ProjectPipelineEvidenceRef[], id = randomUUID()) => ({ id, projection: {
    nodeKey, evidence, state: { lifecycle: nodeKey === 'publish' ? 'active' : 'completed', freshness: 'current', applicability: 'selected' } } })
  const verify = node('verify', [findings]), gate = node('approve', [findings], gateId)
  const graph = { projectId, instance: { id: instanceId }, runId: c.work.runId, roundId: c.work.roundId, historical: false,
    definition: localReviewPipelineConfiguration().template, runState: 'active', round: { state: 'active', inputDigest, generation: 1 },
    nodes: [node('prepare', [snapshot]), verify, gate, node('publish', [], archive.work.nodeInstanceId)] }
  capabilities.register(ProjectPipelinesRuntimeCapability.id, { graph: async () => graph as unknown as ProjectPipelineGraph })
  const records = db.getRepository(ReviewPipelineEvidence)
  const pristine = async () => {
    assert.equal((await reviews.get(s, root.id)).revision, root.revision)
    assert.equal(await records.countBy({ port: 'receipt' }), 0)
  }
  assert.equal((await ops.archive(archive, false)).status, 'unknown')
  await assert.rejects(ops.archive(archive, true), /approval_required/)
  for (const [name, changes] of [
    ['another round', { roundId: randomUUID() }], ['a different gate', { nodeInstanceId: randomUUID() }],
    ['a different policy', { policyRef: 'another.policy@1' }], ['a missing approved report', { evidence: [] }],
    ['a different report', { evidence: [{ ...findings, objectKey: randomUUID() }] }]
  ] as const) await t.test('refuses ' + name + ' at the same head and generation', async () => {
    observed = { ...decision, ...changes } as typeof decision
    await assert.rejects(ops.archive(approved(), true), /approval_required|stale_revision/)
    await pristine()
  })
  observed = decision
  await t.test('rejects an untrusted resolver and checks the original manager at write time', async () => {
    const changed = approved()
    changed.inputs.approval.value.resolverRef = refs.evidence
    await assert.rejects(ops.archive(changed, true), /approval_required/)
    managed = false
    await assert.rejects(ops.archive(approved(), true), /manager_access_revoked/)
    managed = true
    await pristine()
  })
  await t.test('rejects a replaced verifier output even if the old decision is intact', async () => {
    verify.projection.evidence = [{ ...findings, producerOperationId: randomUUID() }]
    await assert.rejects(ops.archive(approved(), true), /stale_revision/)
    verify.projection.evidence = [findings]
    await pristine()
  })
  await t.test('requires the gate to retain the evidence in the decision', async () => {
    gate.projection.evidence = []
    await assert.rejects(ops.archive(approved(), true), /stale_revision/)
    gate.projection.evidence = [findings]
    await pristine()
  })
  await t.test('rejects a changed report body with its previous digest', async () => {
    await records.update(findings.objectKey, { content: { ...report, summary: 'Unapproved replacement' } })
    await assert.rejects(ops.archive(approved(), true), /pipeline_evidence_unavailable/)
    await records.update(findings.objectKey, { content: report })
    await pristine()
  })
  await db.query(`CREATE FUNCTION "${schema}".reject_archive() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'archive unavailable'; END $$`)
  await db.query(`CREATE TRIGGER reject_archive BEFORE INSERT ON "${schema}".plugin_loopfactory_code_review_pipeline_evidence FOR EACH ROW EXECUTE FUNCTION "${schema}".reject_archive()`)
  await assert.rejects(ops.archive(approved(), true), /archive unavailable/)
  assert.equal((await reviews.get(s, root.id)).status, 'ready')
  await db.query(`DROP TRIGGER reject_archive ON "${schema}".plugin_loopfactory_code_review_pipeline_evidence`)
  await t.test('commits once across concurrent calls and recovers a lost response after restart', async () => {
    const receipts = await Promise.all([ops.archive(approved(), true), ops.archive(approved(), true)])
    assert.equal(receipts[0].status, 'succeeded')
    assert.deepEqual(receipts[1], receipts[0])
    const restarted = new ReviewPipelineOperations(service, reviews, db.getRepository(ReviewPipelineDelivery), capabilities)
    managed = false
    graph.runState = graph.round.state = 'completed'
    assert.deepEqual(await restarted.archive(approved(), false), receipts[0])
    assert.deepEqual(await restarted.archive(approved(), true), receipts[0])
    const result = await reviews.get(s, root.id)
    assert.equal(result.summary, report.summary)
    assert.equal(result.revision, root.revision + 1)
    assert.equal(await db.getRepository(ReviewPipelineDelivery).count(), 0)
    assert.equal(await records.countBy({ operationId: archiveId }), 1)
  })
  await t.test('refuses an unrelated report or altered archive receipt on recovery', async () => {
    const other = approved()
    other.inputs.findings = { kind: 'evidence', value: { ...findings, digest: 'a'.repeat(64) } }
    await assert.rejects(ops.archive(other, false), /pipeline_evidence_unavailable|approval_required/)
    const differentGate = approved()
    differentGate.inputs.approval.value.objectKey = randomUUID()
    await assert.rejects(ops.archive(differentGate, false), /pipeline_evidence_unavailable/)
    const differentRound = approved()
    await assert.rejects(ops.archive({ ...differentRound, work: { ...differentRound.work, roundId: randomUUID() } }, true),
      /pipeline_evidence_unavailable/)
    const saved = await records.findOneByOrFail({ operationId: archiveId })
    await records.update(saved.id, { content: { ...saved.content, headSha: 'a'.repeat(40) } })
    await assert.rejects(ops.archive(approved(), false), /pipeline_evidence_unavailable/)
    await records.update(saved.id, { content: saved.content })
    assert.equal((await reviews.get(s, root.id)).revision, root.revision + 1)
  })
  await t.test('reads an older receipt against its original report without upgrading or rewriting it', async () => {
    const saved = await records.findOneByOrFail({ operationId: archiveId })
    const content = { kind: 'platform' as const, headSha: input.headSha, reviewId: root.id, findingsDigest: findings.digest }
    await records.update(saved.id, { content, digest: digest(content) })
    const old = await ops.archive(approved(), false)
    assert.equal(old.status, 'succeeded')
    assert.deepEqual(await ops.archive(approved(), true), old)
    const mismatch = approved()
    mismatch.inputs.findings = { kind: 'evidence', value: { ...findings, producerOperationId: randomUUID() } }
    await assert.rejects(ops.archive(mismatch, false), /pipeline_evidence_unavailable/)
    assert.deepEqual((await records.findOneByOrFail({ id: saved.id })).content, content)
    assert.equal((await reviews.get(s, root.id)).revision, root.revision + 1)
  })
  await t.test('never falls back to a cached archive summary if current evidence becomes unavailable', async () => {
    const view = new ReviewView(reviews, {} as never, service, {} as never, {} as never)
    const detail = async () => (await view.getViewData({ ...s, hostType: 'agent', hostId: s.assistantId } as never,
      VIEW, { selectionId: root.id } as never) as { meta: { detail: Review & { reportUnavailable?: boolean } } }).meta.detail
    assert.equal((await detail()).summary, report.summary)
    verify.projection.state.freshness = 'superseded'
    const hidden = await detail()
    assert.equal(hidden.reportUnavailable, true)
    assert.deepEqual([hidden.summary, hidden.findings], ['', []])
    verify.projection.state.freshness = 'current'
    assert.equal((await detail()).summary, report.summary)
  })
})
