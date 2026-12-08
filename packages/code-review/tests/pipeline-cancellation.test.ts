import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { projectPipelineCancelSchema } from '@xpert-ai/contracts'
import { ProjectPipelineCommandsRuntimeCapability, ProjectPipelinesRuntimeCapability } from '@xpert-ai/plugin-sdk'
import { ReviewPipelineAutomation } from '../src/pipeline/automation.js'

test('automation cancellation targets the observed run and leaves a superseding round untouched', async () => {
  const projectId = randomUUID(), instanceId = randomUUID(), roundId = randomUUID(), runId = randomUUID()
  const requestId = randomUUID(), owner = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }
  const run = { id: requestId, settings: { pipeline: { projectId } }, pipelineInstanceId: instanceId, pipelineRoundId: roundId }
  const graph = { runId, roundId, actions: { cancel: true } }
  const requests: unknown[] = []
  const capabilities = { require(key: unknown) {
    if (key === ProjectPipelinesRuntimeCapability) return { async graph(context: unknown, id: string) {
      assert.deepEqual(context, { actor: owner, projectId }); assert.equal(id, instanceId); return graph
    } }
    if (key === ProjectPipelineCommandsRuntimeCapability) return { async cancel(_context: unknown, input: unknown) {
      requests.push(projectPipelineCancelSchema.parse(input))
    } }
    throw new Error('Unexpected capability')
  } }
  const automation = Object.assign(Object.create(ReviewPipelineAutomation.prototype), { capabilities })
  await automation.cancel(owner, run)
  assert.deepEqual(requests, [{ instanceId, requestId, runId }])
  graph.roundId = randomUUID()
  await automation.cancel(owner, run)
  graph.roundId = roundId; graph.actions.cancel = false
  await automation.cancel(owner, run)
  assert.equal(requests.length, 1)
})
