import { FileDeliveryView, deliveryCards, DELIVERY_VIEW, DELIVERY_VIEW_KEY } from './delivery-view'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { randomUUID } from 'node:crypto'
import { HttpException } from '@nestjs/common'
import { checkProjectPipelineConfiguration, WorkflowNodeTypeEnum, type ProjectPipelineExtensionDescriptor } from '@xpert-ai/contracts'
import { projectPipelineContributionSchema, AgentRuntimeFactoryCapability, ProjectPipelineCatalogRuntimeCapability,
  ProjectPipelineCommandsRuntimeCapability, type AgentInvocation } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { FileDeliveryStore, operationRoot } from './store'
import { FileDeliveryContribution, fileConfiguration, fileDescriptors } from './pipeline'
import { FileImplementationSubscription } from './adapters'
import { refs, candidateSchema, candidateManifestSchema, type Candidate } from './contracts'
import { bytesHash } from './files'
import { digest } from '../constants'
import { FileDeliveryMiddleware } from './middleware'

describe('file delivery isolation and evidence', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(async () => { await f.db.destroy() })
  const candidate = async (): Promise<Candidate> => {
    const operationId = randomUUID(), root = `${operationRoot(f.row.id, operationId)}/candidate`
    const file = await f.files.put(f.scope, `${root}/files/package.tgz`, Buffer.from('exact-package-bytes'))
    const bundle = await f.files.putJson(f.scope, `${root}/review-bundle.json`, { baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), files: [], sources: [] })
    const source = await f.files.put(f.scope, `${root}/files/index.js`, Buffer.from('export const answer = 42'))
    const test = await f.files.put(f.scope, `${root}/files/index.test.js`, Buffer.from('test evidence'))
    const files = [{ ...file, kind: 'package' as const }, { ...source, kind: 'source' as const }, { ...test, kind: 'test' as const }]
    return candidateSchema.parse({ schemaVersion: 1, operationId, invocationId: randomUUID(), decision: 'completed', summary: 'Fixture candidate',
      report: await f.files.put(f.scope, `${root}/report.md`, Buffer.from('CLI evidence')), files, bundle, candidateDigest: digest({ files, bundle }) })
  }
  const reviewed = async (decision = 'pass', priority?: string) => {
    const value = await candidate()
    const c = f.context({ candidate: { kind: 'evidence', value: f.input(value, refs.candidateSchema) },
      verification: { kind: 'evidence', value: f.input({ schemaVersion: 1, operationId: randomUUID(), candidateDigest: value.candidateDigest,
        decision, summary: 'Actual checks', markdown: 'Independent report', evidence: [] }, refs.verificationSchema) },
      review: { kind: 'evidence', value: f.input({ reviewId: randomUUID(), headSha: 'b'.repeat(40), pass: 'verify',
        inputDigest: f.base.work.inputDigest, summary: 'Verified findings', findings: priority ? [{ priority }] : [] }, refs.findings) } })
    return { c, value }
  }

  it('uses the current catalog protocol and keeps start idempotent after requirement revision', async () => {
    const { nativeModelBudgetPolicy: _policy, ...configuration } = structuredClone(fileConfiguration)
    for (const value of Object.values(configuration.binding.executorBindings ?? {}))
      if (value.kind === 'assistant') value.selectionKey = randomUUID()
    const binding = { id: randomUUID(), revision: 1, createdAt: new Date().toISOString(), configuration }
    f.capabilities.register(ProjectPipelineCatalogRuntimeCapability, {
      bindings: async (_c, request) => { expect(request?.protocol).toBe(3); return { items: [binding], next: null } },
      binding: async (_c, id, request) => { expect(id).toBe(binding.id); expect(request?.protocol).toBe(3); return binding },
      list: async () => { throw Error('unused') }, configure: async () => { throw Error('unused') }
    })
    const start = jest.spyOn(f.capabilities.require(ProjectPipelineCommandsRuntimeCapability), 'start')
      .mockResolvedValue({ instanceId: randomUUID(), runId: randomUUID(), roundId: randomUUID(), revision: 1 })
    const input = { title: 'One case', requirement: 'Original requested work' }
    const first = await f.store.start(f.scope, 'one-request', input)
    expect(start).toHaveBeenCalledTimes(1)
    const revised = await f.files.put(f.scope, '.loopfactory/revision.md', Buffer.from('Revised work'))
    await f.store.cases.update(first.caseId, { revision: 2, specification: revised })
    expect((await f.store.start(f.scope, 'one-request', input)).caseId).toBe(first.caseId)
    expect(start).toHaveBeenCalledTimes(1)
    await expect(f.store.start(f.scope, 'one-request', { ...input, requirement: 'Changed initial input' })).rejects.toThrow('write_conflict')
  })
  it('returns actionable platform rejection codes without suggesting blind retries', async () => {
    const unexpected = () => { throw Error('unused') }
    const middleware = new FileDeliveryMiddleware(f.store, f.stages, f.implementation).createMiddleware({ role: 'entry' }, {
      ...f.actor, projectId: f.projectId, conversationId: randomUUID(), xpertId: randomUUID(),
      node: { id: randomUUID(), key: 'files', type: WorkflowNodeTypeEnum.MIDDLEWARE, provider: 'loopfactory-file-delivery' },
      tools: new Map(), runtime: { capabilities: f.capabilities, createModelClient: unexpected, wrapWorkflowNodeExecution: unexpected }
    })
    jest.spyOn(f.store, 'start').mockRejectedValue(new HttpException({ code: 'PIPELINE_CLIENT_UPGRADE_REQUIRED' }, 409))
    const start = middleware.tools!.find(tool => tool.name === 'file_delivery_start')!
    expect(JSON.parse(await start.invoke({ requestKey: 'stable', title: 'Fixture', requirement: 'Fixture work' })))
      .toMatchObject({ ok: false, code: 'PIPELINE_CLIENT_UPGRADE_REQUIRED', outcome: 'unknown',
        nextAction: 'inspect_request_outcome', inspection: { tool: 'file_delivery_get' } })
    expect(middleware.tools!.map(tool => tool.name)).toEqual(['file_delivery_start', 'file_delivery_get', 'file_delivery_revise'])
  })

  it('authorizes each file read, checks hashes, preserves identical writes and rejects traversal', async () => {
    const ref = await f.files.put(f.scope, 'evidence/one.txt', Buffer.from('one'))
    expect(await f.files.put(f.scope, ref.path, Buffer.from('one'))).toEqual(ref)
    await expect(f.files.put(f.scope, ref.path, Buffer.from('two'))).rejects.toThrow('write_conflict')
    await expect(f.files.read(f.scope, '../escape')).rejects.toThrow()
    f.memory.set(ref.path, Buffer.from('bad'))
    await expect(f.files.verified(f.scope, ref)).rejects.toMatchObject({ code: 'sealed_file_changed' })
    f.revoke(); await expect(f.files.read(f.scope, ref.path)).rejects.toThrow('project_denied')
  })
  it('collects no output from an Assistant turn alone and rejects another producer', async () => {
    const c = f.context(); await f.stages.prepare(c, 'dispatch')
    expect(await f.store.collect(c)).toBeNull()
    await expect(f.stages.context(c, { ...c.executor, conversationId: randomUUID() }, c.work.operationId))
      .rejects.toMatchObject({ code: 'file_producer_mismatch' })
    await expect(f.store.operation({ ...c, projectId: randomUUID() }, c.work.operationId)).rejects.toThrow('project_denied')
  })
  it('survives service reconstruction and rejects forged, superseded or modified evidence', async () => {
    const c = f.context(); await f.store.begin(c, 'dispatch')
    const value = { schemaVersion: 1, operationId: c.work.operationId, taskId: randomUUID(), executionId: randomUUID(), invocationId: randomUUID(), summary: 'delegated' }
    const output = await f.store.seal(c, { dispatch: { schemaRef: refs.dispatchSchema, value } })
    const recreated = new FileDeliveryStore(f.store.cases, f.store.operations, f.capabilities, f.files)
    expect(await recreated.collect(c)).toEqual(output)
    await expect(recreated.read(c, { ...output.dispatch, producerOperationId: randomUUID() })).rejects.toMatchObject({ code: 'file_evidence_invalid' })
    const pending = f.context(); await f.store.begin(pending, 'dispatch'); f.supersede()
    await expect(f.store.seal(pending, { dispatch: { schemaRef: refs.dispatchSchema, value } })).rejects.toMatchObject({ code: 'file_operation_not_active' })
    const saved = await f.store.operation(c, c.work.operationId)
    f.memory.set(saved.outputs!.dispatch.file.path, Buffer.from('{}'))
    await expect(recreated.collect(c)).rejects.toMatchObject({ code: 'sealed_file_changed' })
  })
  it('requires an actual verification file, correct candidate identity and evidence for pass', async () => {
    const value = await candidate(), c = f.context({ candidate: { kind: 'evidence', value: f.input(value, refs.candidateSchema) } })
    await f.stages.prepare(c, 'verify')
    const root = operationRoot(f.row.id, c.work.operationId), path = `${root}/work/verification.json`
    const report = { schemaVersion: 1, operationId: c.work.operationId, candidateDigest: value.candidateDigest, decision: 'pass', summary: 'Checked', markdown: 'Ran test', evidence: [] }
    await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toThrow('file_missing')
    f.memory.set(path, Buffer.from(JSON.stringify(report)))
    await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toMatchObject({ code: 'file_verification_evidence_required' })
    const log = await f.files.put(c, `${root}/work/test.log`, Buffer.from('real fixture output'))
    for (const evidence of [{ ...log, path: 'test.log' }, { ...log, path: `${operationRoot(f.row.id, randomUUID())}/work/test.log` }]) {
      f.memory.set(path, Buffer.from(JSON.stringify({ ...report, evidence: [evidence] })))
      await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toMatchObject({
        code: 'file_verification_evidence_scope', message: expect.stringContaining(`${root}/work/`)
      })
      expect(await f.store.collect(c)).toBeNull()
    }
    f.memory.set(path, Buffer.from(JSON.stringify({ ...report, evidence: [{ ...log, bytes: 256 * 1024 + 1 }] })))
    await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toMatchObject({
      code: 'file_verification_evidence_scope', message: expect.stringContaining('262144 bytes')
    })
    f.memory.set(path, Buffer.from(JSON.stringify({ ...report, candidateDigest: 'f'.repeat(64), evidence: [log] })))
    await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toMatchObject({ code: 'file_verification_candidate_mismatch' })
    f.memory.set(path, Buffer.from(JSON.stringify({ ...report, evidence: [log] })))
    const first = await f.stages.submitVerification(c, c.executor, c.work.operationId)
    expect(await f.stages.submitVerification(c, c.executor, c.work.operationId)).toEqual(first)
  })
  it('routes only from the current candidate, Agent verification and declared Code Review severity', async () => {
    const pass = await reviewed(); expect(await f.stages.readiness(pass.c)).toMatchObject({ outcome: 'deliver' })
    const fail = await reviewed('rework'); expect(await f.stages.readiness(fail.c)).toMatchObject({ outcome: 'rework' })
    const issue = await reviewed('pass', 'P1'); expect(await f.stages.readiness(issue.c)).toMatchObject({ outcome: 'rework' })
    const blocked = await reviewed('needs_input'); expect(await f.stages.readiness(blocked.c)).toMatchObject({ status: 'blocked' })
    f.memory.set(pass.value.files[0].path, Buffer.from('tampered'))
    await expect(f.stages.readiness(pass.c)).rejects.toMatchObject({ code: 'sealed_file_changed' })
  })
  it('exports the original package bytes once with reports and never grants formal acceptance', async () => {
    const { c, value } = await reviewed(); await f.stages.prepare(c, 'deliver')
    const first = await f.stages.export(c, c.executor, c.work.operationId, 'Delivered original bytes')
    expect(first.receipt?.acceptance).toBe('agent-report-only')
    const output = first.receipt!.files[0]
    expect(output.sha256).toBe(value.files[0].sha256)
    expect((await f.files.verified(c, output)).equals(await f.files.verified(c, value.files[0]))).toBe(true)
    expect((await f.stages.export(c, c.executor, c.work.operationId, 'Retry')).outputs).toEqual(first.outputs)
    expect(f.memory.has(`${operationRoot(f.row.id, c.work.operationId)}/delivery/reports/code-review.json`)).toBe(true)
  })
  it('presents every sealed deliverable with authorized file handles and rejects tampering', async () => {
    const { c, value } = await reviewed(); await f.stages.prepare(c, 'deliver')
    const exported = await f.stages.export(c, c.executor, c.work.operationId, 'Ready to download')
    expect(exported.receipt!.files.map(file => file.kind)).toEqual(['package', 'source', 'test', 'report', 'report'])
    const cards = await deliveryCards(f.store, f.scope, c.work.operationId)
    expect(cards[0].open).toEqual({ target: 'workbench.view', viewKey: DELIVERY_VIEW_KEY, selectionId: c.work.operationId })
    const host = Object.assign({} as XpertResolvedViewHostContext, { ...f.actor, hostType: 'agent', hostId: c.executor.xpertId,
      runtimeScope: { projectId: f.projectId } })
    const view = new FileDeliveryView(f.store)
    const request = { fileKey: 'delivery-file', targetId: `${c.work.operationId}:0`, purpose: 'download' as const }
    const file = await view.resolveViewFile(host, DELIVERY_VIEW, request)
    expect(file.size).toBe(value.files[0].bytes)
    await expect(view.resolveViewFile({ ...host, runtimeScope: { ...host.runtimeScope!, projectId: randomUUID() } }, DELIVERY_VIEW, request)).rejects.toThrow()
    f.memory.set(exported.receipt!.files[0].path, Buffer.alloc(exported.receipt!.files[0].bytes, 0))
    await expect(view.resolveViewFile(host, DELIVERY_VIEW, request)).rejects.toMatchObject({ code: 'sealed_file_changed' })
    f.revoke()
    await expect(view.getViewData(host, DELIVERY_VIEW, { selectionId: c.work.operationId })).rejects.toThrow('project_denied')
  })
  it('requires a finished rework round and fences concurrent requirement revisions', async () => {
    const input = { caseId: f.row.id, expectedRevision: 1, requirement: 'Preserve original scope; fix reported bug.' }
    await expect(f.store.revise(f.scope, input)).rejects.toMatchObject({ code: 'file_rework_not_ready' })
    f.setState('waiting', 'awaiting_new_subject')
    const changed = await f.store.revise(f.scope, input)
    expect(changed.requirementRevision).toBe(2)
    await f.store.revise(f.scope, input)
    expect(f.nextRound.mock.calls).toHaveLength(2)
    expect(f.nextRound.mock.calls[0]).toEqual(f.nextRound.mock.calls[1])
    await expect(f.store.revise(f.scope, { ...input, requirement: 'Different feedback' })).rejects.toMatchObject({ code: 'file_revision_conflict' })
    await expect(f.store.current(f.scope, f.base.subjects[0])).rejects.toMatchObject({ code: 'file_requirement_superseded' })
  })

  it('observes/cancels the original Invocation without replay, including cancellation after supersession', async () => {
    const dispatch = f.context(); await f.store.begin(dispatch, 'dispatch')
    const invocationId = randomUUID(), taskId = randomUUID(), executionId = randomUUID()
    const caller = { ...f.actor, projectId: f.projectId, xpertId: dispatch.executor.xpertId, workspaceId: dispatch.executor.workspaceId,
      executionId: dispatch.executor.executionId, conversationId: dispatch.executor.conversationId, agentKey: 'developer' }
    await f.store.operations.update(dispatch.work.operationId, { runtimeScope: caller })
    const output = await f.store.seal(dispatch, { dispatch: { schemaRef: refs.dispatchSchema, value: { schemaVersion: 1,
      operationId: dispatch.work.operationId, invocationId, taskId, executionId, summary: 'delegated' } } })
    const c = f.context({ dispatch: { kind: 'evidence', value: output.dispatch } })
    const current: AgentInvocation = { id: invocationId, status: 'running', revision: 1,
      scope: { ...f.actor, projectId: f.projectId, conversationId: dispatch.executor.conversationId, parentExecutionId: executionId, callerAgentKey: 'developer' },
      request: { target: { bindingId: 'codex', provider: 'loopfactory-codex', revision: '1', reference: 'codex', configuration: {} }, callId: 'fixture', input: { prompt: 'Implement' } },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    const inspect = jest.fn(async () => current), cancel = jest.fn(async () => current), start = jest.fn(async () => { throw Error('must_not_replay') })
    f.capabilities.register(AgentRuntimeFactoryCapability, { createScopedApi: scope => {
      expect(scope).toEqual(caller); return { inspect, cancel, start, respond: async () => { throw Error('unused') } }
    } })
    const adapter = new FileImplementationSubscription(f.implementation)
    const pending = await adapter.execute(c)
    expect(pending).toMatchObject({ status: 'pending', receiptKey: c.work.operationId })
    expect(pending.execution).toBeUndefined()
    current.status = 'unknown'
    expect(await adapter.inspect(c)).toMatchObject({ status: 'unknown' })
    f.supersede()
    expect(await adapter.cancel(c)).toMatchObject({ status: 'unknown' })
    expect(cancel).toHaveBeenCalledWith(invocationId); expect(inspect).toHaveBeenCalledWith(invocationId); expect(start).not.toHaveBeenCalled()
  })
})

it('declares a valid native DAG with separate dispatch/wait and reusable review ports', () => {
  const reviewDescriptors: ProjectPipelineExtensionDescriptor[] = [
    { kind: 'schema', ref: refs.reviewBundle }, { kind: 'schema', ref: refs.findings },
    ...[refs.correctness, refs.security, refs.reviewVerify].map(ref => ({ kind: 'operation' as const, ref,
      effects: 'isolated_write' as const, idempotency: 'keyed_receipt' as const, requiredCapabilities: [],
      inputs: { snapshot: { schemaRef: refs.reviewBundle, cardinality: 'one' as const },
        ...(ref === refs.reviewVerify ? { candidates: { schemaRef: refs.findings, cardinality: 'collection' as const } } : {}) }, outputs: { findings: refs.findings } }))
  ]
  expect(checkProjectPipelineConfiguration(fileConfiguration, [...fileDescriptors, ...reviewDescriptors,
    { kind: 'completion', ref: 'platform.output-validated@1' }])).toMatchObject({ valid: true, issues: [] })
  expect(projectPipelineContributionSchema.parse(new FileDeliveryContribution()).configurations).toHaveLength(1)
  if (fileConfiguration.template.executionAuthority !== 'platform') throw Error('Expected platform template')
  expect(fileConfiguration.template.roundPolicy.maxRounds).toBeUndefined()
  expect(fileConfiguration.template.nodes.find(node => node.key === 'implementation')?.kind).toBe('external_wait')
  expect(candidateManifestSchema.safeParse({ operationId: randomUUID(), files: [] }).success).toBe(false)
  expect(bytesHash(Buffer.from('candidate'))).toHaveLength(64)
})
