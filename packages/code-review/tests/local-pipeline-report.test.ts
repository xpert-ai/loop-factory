import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { ProjectPipelinesRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { ReviewPipelineService } from '../src/pipeline/service.js'
import { localReviewPipelineConfiguration } from '../src/pipeline/configuration.js'
import { refs } from '../src/pipeline/contract.js'

test('local snapshot exposes only its completed, version-bound final pipeline report', async () => {
  const projectId = randomUUID(), id = randomUUID(), instanceId = randomUUID(), operationId = randomUUID()
  const roundId = randomUUID(), nodeId = randomUUID()
  const scope = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID(), assistantId: randomUUID() }
  const snapshot = { title: 'Local fixture', body: '', url: '', state: 'local', author: 'fixture',
    baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), files: [], comments: [], checks: [], warnings: [], fetchedAt: new Date().toISOString() }
  const record = { id, ref: { provider: 'local_git', repository: 'fixture', bundleDigest: 'c'.repeat(64) }, snapshot, pipelineProjectId: projectId, pipelineDispatch: { kind: 'start' } }
  const snapshotRef = { schemaRef: refs.snapshot }, findingsRef = { schemaRef: refs.findings, producerOperationId: operationId }
  const report = { reviewId: operationId, headSha: snapshot.headSha, inputDigest: 'd'.repeat(64), pass: 'verify', summary: 'Regression confirmed', findings: [] }
  const state = { lifecycle: 'completed', freshness: 'current', applicability: 'selected' }
  let lifecycle = 'completed', authorized = true, currentReviewId = id
  const service = Object.assign(Object.create(ReviewPipelineService.prototype), {
    bindings: { async findOneBy() { return { currentReviewId, instanceId } } },
    capabilities: { require(key: unknown) {
      assert.equal(key, ProjectPipelinesRuntimeCapability)
      return { async graph(context: unknown) {
        assert.deepEqual(context, { projectId, actor: { tenantId: scope.tenantId, organizationId: scope.organizationId, userId: scope.userId } })
        if (!authorized) throw new Error('project_access_revoked')
        return { projectId, instance: { id: instanceId }, roundId, historical: false, round: { inputDigest: 'd'.repeat(64) },
          definition: localReviewPipelineConfiguration().template,
          nodes: [{ projection: { nodeKey: 'prepare', state, evidence: [snapshotRef] } },
            { id: nodeId, projection: { nodeKey: 'verify', state: { ...state, lifecycle }, evidence: [findingsRef] } }] }
      } }
    } },
    async read(_context: unknown, ref: unknown, bindingId: string) {
      assert.equal(bindingId, id)
      return ref === snapshotRef ? { reviewId: id, ref: record.ref, snapshot, instructions: '' } : report
    }
  })
  const result = await service.finalReport(scope, record)
  assert.equal(result?.summary, report.summary)
  assert.deepEqual(result?.pipeline, { instanceId, roundId, nodeId, historical: false })
  state.freshness = 'superseded'; assert.equal(await service.finalReport(scope, record), null)
  state.freshness = 'current'; state.applicability = 'excluded'; assert.equal(await service.finalReport(scope, record), null)
  state.applicability = 'selected'
  lifecycle = 'active'; assert.equal(await service.finalReport(scope, record), null)
  lifecycle = 'completed'; report.headSha = 'e'.repeat(40)
  await assert.rejects(service.finalReport(scope, record), /pipeline_evidence_unavailable/)
  report.headSha = snapshot.headSha; authorized = false
  await assert.rejects(service.finalReport(scope, record), /project_access_revoked/)
  authorized = true; currentReviewId = randomUUID()
  assert.equal(await service.finalReport(scope, record), null)
})
