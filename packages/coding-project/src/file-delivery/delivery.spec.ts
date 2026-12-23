import { LocalPackageReport } from './dashboard'
import { unzipSync } from 'fflate'
import { deliveryArtifacts } from './delivery-archive'
import { FileDeliveryView, deliveryCards, DELIVERY_VIEW, DELIVERY_VIEW_KEY } from './delivery-view'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { randomUUID } from 'node:crypto'
import { HttpException } from '@nestjs/common'
import { checkProjectPipelineConfiguration, WorkflowNodeTypeEnum, type ProjectPipelineExtensionDescriptor } from '@xpert-ai/contracts'
import { isProjectPipelineOutputRejection, projectPipelineContributionSchema, AgentRuntimeFactoryCapability, ProjectPipelineCatalogRuntimeCapability, ProjectPipelinesRuntimeCapability,
  ProjectPipelineCommandsRuntimeCapability, type AgentInvocation } from '@xpert-ai/plugin-sdk'
import { fileFixture } from './delivery.fixture'
import { caseRoot, FileDeliveryStore, operationRoot } from './store'
import { FileDeliveryContribution, fileConfiguration, fileDescriptors } from './pipeline'
import { FileExport, FileImplementationSubscription, FileVerify } from './adapters'
import { refs, candidateSchema, candidateManifestSchema, deliverySchema } from './contracts'
import { bytesHash } from './files'
import { digest } from '../constants'
import { FileDeliveryMiddleware } from './middleware'

describe('file delivery isolation and evidence', () => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  beforeEach(async () => { f = await fileFixture() })
  afterEach(async () => { await f.db.destroy() })
  const candidate = async () => {
    const producer = f.context()
    await f.store.begin(producer, 'implementation')
    const operationId = producer.work.operationId, root = `${operationRoot(f.row.id, operationId)}/candidate`
    const file = await f.files.put(f.scope, `${root}/files/package.tgz`, Buffer.from('exact-package-bytes'))
    const bundle = await f.files.putJson(f.scope, `${root}/review-bundle.json`, {
      requestId: randomUUID(), repository: 'fixture', title: 'Candidate', baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40),
      files: [{ filename: 'index.js', status: 'added', additions: 1, deletions: 0 }],
      sources: [{ path: 'index.js', base: null, head: 'export const answer = 42' }] })
    const source = await f.files.put(f.scope, `${root}/files/index.js`, Buffer.from('export const answer = 42'))
    const test = await f.files.put(f.scope, `${root}/files/index.test.js`, Buffer.from('test evidence'))
    const files = [{ ...file, kind: 'package' as const }, { ...source, kind: 'source' as const }, { ...test, kind: 'test' as const }]
    const value = candidateSchema.parse({ schemaVersion: 1, operationId, invocationId: randomUUID(), decision: 'completed', summary: 'Fixture candidate',
      report: await f.files.put(f.scope, `${root}/report.md`, Buffer.from('CLI evidence')), files, bundle, candidateDigest: digest({ files, bundle }) })
    const output = await f.store.seal(producer, { candidate: { schemaRef: refs.candidateSchema, value } })
    return { value, input: { kind: 'evidence' as const, value: output.candidate } }
  }
  const reviewed = async (decision = 'pass', priority?: string) => {
    const { value, input } = await candidate()
    const verify = f.context({ candidate: input }), operationId = verify.work.operationId
    await f.stages.prepare(verify, 'verify')
    const work = `${operationRoot(f.row.id, operationId)}/work`
    await f.files.putJson(verify, `${work}/verification.json`, { schemaVersion: 1, operationId, candidateDigest: value.candidateDigest,
      decision, summary: 'Actual checks', markdown: 'Independent report',
      evidence: [await f.files.put(verify, `${work}/test.log`, Buffer.from('Checks ran'))] })
    const { outputs } = await f.stages.submitVerification(verify, verify.executor, operationId)
    const reviewId = randomUUID()
    const c = f.context({ candidate: input, verification: { kind: 'evidence', value: outputs!.verification },
      review: { kind: 'evidence', value: f.input({ reviewId, headSha: 'b'.repeat(40), pass: 'verify',
        inputDigest: f.base.work.inputDigest, summary: 'Verified findings', findings: priority ? [{ priority }] : [] }, refs.findings, reviewId) } })
    for (const [port, node] of Object.entries({ candidate: 'implementation', verification: 'verify', review: 'review-verify' })) {
      const ref = c.inputs[port]
      if (ref.kind === 'evidence') f.completed.set(node, structuredClone(ref.value))
    }
    return { c, value, verify, log: `${operationRoot(f.row.id, operationId)}/sealed/checks/test.log` }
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
    const row = await f.store.get(f.scope, first.caseId)
    const api = f.capabilities.require(ProjectPipelinesRuntimeCapability)
    const original = await api.graph(f.scope, row.instanceId!)
    original.round.inputDigest = digest([f.store.version(row)])
    const revised = await f.files.put(f.scope, `${caseRoot(row.id)}/specification-v2.md`, Buffer.from('Revised work'))
    await f.store.cases.update(row.id, { revision: 2, specification: revised })
    const current = { ...original, roundId: randomUUID(), round: { ...original.round, sequence: 2,
      inputDigest: digest([f.store.version(await f.store.get(f.scope, row.id))]) } }
    jest.spyOn(api, 'graph').mockImplementation(async (_c, _id, options) =>
      options?.roundId === original.roundId ? { ...original, historical: true } : current)
    const rounds = jest.spyOn(api, 'rounds').mockImplementation(async (_c, _id, options) => options?.after
      ? { items: [{ id: original.roundId, runId: original.runId, sequence: 1, generation: 1, state: 'completed',
        current: false, createdAt: new Date().toISOString() }], next: null }
      : { items: [], next: current.roundId })
    const put = jest.spyOn(f.files, 'put')
    expect(await f.store.start(f.scope, 'one-request', input)).toMatchObject({
      caseId: first.caseId, requirementState: 'current', roundId: current.roundId })
    expect(rounds).toHaveBeenCalledTimes(2)
    const changed = 'Changed initial input'
    f.memory.set(row.specification.path, Buffer.from(changed))
    await expect(f.store.start(f.scope, 'one-request', { ...input, requirement: changed }))
      .rejects.toThrow('file_request_identity_conflict')
    expect(start).toHaveBeenCalledTimes(1)
    expect(put).not.toHaveBeenCalled()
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
    const { contract } = await f.stages.context(c, c.executor, c.work.operationId)
    expect(contract).toMatchObject({ handoff: { pathBase: 'invocation-handoff',
      delivery: { mode: 'files', paths: ['candidate.json'], reportPath: 'report.md' },
      resultPath: 'result.json', requiredEvidence: ['candidate.json'] } })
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
  it('guides the verifier to submit an inconclusive result even when installation is blocked', async () => {
    const { value, input } = await candidate(), c = f.context({ candidate: input })
    const adapter = new FileVerify(f.stages, f.store)
    const { prompt } = await adapter.prepare(c)
    const operationId = c.work.operationId
    const path = `${operationRoot(f.row.id, operationId)}/work/verification.json`
    expect(prompt).toContain(path)
    expect(prompt).toContain('candidate.candidateDigest')
    expect(prompt).toContain('file_delivery_submit_verification')
    expect(prompt).toMatch(/pass .*evidence/i)
    expect(prompt).toMatch(/rework .*candidate/i)
    expect(prompt).toMatch(/needs_input .*blocked/i)

    await f.files.putJson(c, path, { schemaVersion: 1, operationId, candidateDigest: value.candidateDigest,
      decision: 'needs_input', summary: 'Installation blocked', markdown: 'Missing registry access. No tests ran.', evidence: [] })
    const receipt = await f.stages.submitVerification(c, c.executor, operationId)
    expect(receipt.submitted).toBe(true)
    expect(await adapter.reconcile(c)).toEqual(receipt.outputs)
  })
  it('requires an actual verification file, correct candidate identity and evidence for pass', async () => {
    const { value, input } = await candidate(), c = f.context({ candidate: input })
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
    for (const [wrongIdentity, guidance] of [
      [{ operationId: value.operationId }, 'top-level operationId'],
      [{ candidateDigest: value.files[0].sha256 }, 'candidate.candidateDigest']
    ] as const) {
      f.memory.set(path, Buffer.from(JSON.stringify({ ...report, ...wrongIdentity, evidence: [log] })))
      await expect(f.stages.submitVerification(c, c.executor, c.work.operationId)).rejects.toMatchObject({
        code: 'file_verification_candidate_mismatch', message: expect.stringContaining(guidance)
      })
      expect(await f.store.collect(c)).toBeNull()
    }
    f.memory.set(path, Buffer.from(JSON.stringify({ ...report, evidence: [log] })))
    const adapter = new FileVerify(f.stages, f.store)
    expect(await adapter.reconcile(c)).toBeNull()
    const first = await f.stages.submitVerification(c, c.executor, c.work.operationId)
    expect(await adapter.reconcile(c)).toEqual(first.outputs)
    expect(await adapter.reconcile(c)).toEqual(first.outputs)
    await expect(adapter.reconcile({ ...c, executor: { ...c.executor, executionId: randomUUID() } }))
      .rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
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
    const before = [...f.memory.keys()]
    const adapter = new FileExport(f.stages, f.store)
    expect(await adapter.reconcile(c)).toEqual(first.outputs)
    expect(await adapter.reconcile(c)).toEqual(first.outputs)
    expect([...f.memory.keys()]).toEqual(before)
    expect(first.receipt?.acceptance).toBe('agent-report-only')
    const [archive, output] = first.receipt!.files
    expect(archive.kind).toBe('archive')
    const entries = unzipSync(await f.files.verified(c, archive))
    expect(Object.keys(entries)).toEqual(['package.tgz', 'index.js', 'index.test.js', 'reports/verification.json', 'reports/code-review.json'])
    for (const file of first.receipt!.files.slice(1)) {
      const path = file.path.split('/delivery/')[1].replace(/^files\//, '')
      expect(Buffer.from(entries[path])).toEqual(await f.files.verified(c, file))
    }
    expect(output.sha256).toBe(value.files[0].sha256)
    expect((await f.files.verified(c, output)).equals(await f.files.verified(c, value.files[0]))).toBe(true)
    expect((await f.stages.export(c, c.executor, c.work.operationId, 'Retry')).outputs).toEqual(first.outputs)
    expect(f.memory.has(`${operationRoot(f.row.id, c.work.operationId)}/delivery/reports/code-review.json`)).toBe(true)
  })
  it('seals a reproducible ZIP with nested Unicode names and never includes unrelated workspace files', async () => {
    const c = f.context(), root = operationRoot(f.row.id, c.work.operationId) + '/delivery/'
    const input = [
      { ...await f.files.put(c, root + 'files/demo.tgz', Buffer.from('verified')), kind: 'package' as const },
      { ...await f.files.put(c, root + 'files/源码/拾事.js', Buffer.from('export {}')), kind: 'source' as const }
    ]
    await f.files.put(c, root + 'scratch.log', Buffer.from('not part of the delivery'))
    const seal = () => deliveryArtifacts(f.files, c, root, input, { deliveryFormat: 'zip' })
    const [archive] = await seal()
    expect(archive.path).toBe(root + 'demo-delivery.zip')
    expect(Object.keys(unzipSync(await f.files.verified(c, archive)))).toEqual(['demo.tgz', '源码/拾事.js'])
    expect(await seal()).toEqual([archive])
  })
  it.each([['Readme', 'README'], ['folder', 'folder/name'], ['é', 'e\u0301']])(
    'rejects ambiguous archive paths %s and %s before publishing', async (a, b) => {
      const c = f.context(), root = operationRoot(f.row.id, c.work.operationId) + '/delivery/'
      const input = await Promise.all([a, b].map(async name => ({
        ...await f.files.put(c, root + 'files/' + name, Buffer.from(name)), kind: 'package' as const
      })))
      await expect(deliveryArtifacts(f.files, c, root, input, {})).rejects.toMatchObject({ code: 'file_archive_path_conflict' })
      expect([...f.memory.keys()].some(path => path.endsWith('.zip'))).toBe(false)
    })
  it('counts a verified, review-bound package once and separately checks archive integrity and scope', async () => {
    const { c } = await reviewed()
    Object.assign(c.parameters, { deliveryFormat: 'zip_and_files' })
    await f.stages.prepare(c, 'deliver')
    const report = new LocalPackageReport(f.store)
    const row = { id: c.work.instanceId, templateKey: 'loopfactory.package-local', templateVersion: '1.1.0' }
    const projects = [{ projectId: c.projectId, byInstance: [row, row] }]
    const window = { from: '2000-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' }
    const read = () => report.read(c.actor, projects, window, row.templateVersion, true)
    expect((await read()).samples).toMatchObject([{ stage: 3, zipVerified: null }])
    const { receipt } = await f.stages.export(c, c.executor, c.work.operationId, 'Ready')
    expect((await report.read(c.actor, projects, window, row.templateVersion)).samples)
      .toMatchObject([{ stage: 4, zipReady: true, zipVerified: null }])
    expect((await read()).samples).toMatchObject([{ stage: 4, zipVerified: true, zipRequested: true, extraRounds: 0 }])
    await f.stages.export(c, c.executor, c.work.operationId, 'Retry')
    expect((await read()).samples).toHaveLength(1)
    expect((await report.read({ ...c.actor, organizationId: randomUUID() }, projects, window, row.templateVersion)).samples).toHaveLength(0)
    expect((await report.read(c.actor, projects, window, '1.0.0')).samples).toHaveLength(0)
    f.memory.delete(receipt!.files.find(r => r.kind === 'archive')!.path)
    expect((await read()).samples).toMatchObject([{ stage: 4, zipVerified: false, incomplete: true }])
    f.memory.delete(operationRoot(f.row.id, c.work.operationId) + '/sealed/delivery.json')
    expect((await read()).samples).toMatchObject([{ stage: 3, incomplete: true }])
  })
  it('does not advance a sealed rework decision to verified', async () => {
    const { c } = await reviewed('rework')
    const report = new LocalPackageReport(f.store)
    const run = { id: c.work.instanceId, templateKey: 'loopfactory.package-local', templateVersion: '1.1.0' }
    const result = await report.read(c.actor, [{ projectId: c.projectId, byInstance: [run] }],
      { from: '2000-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' }, '1.1.0')
    expect(result.samples).toMatchObject([{ stage: 1, incomplete: false }])
  })
  it.each(['zip', 'files'] as const)('respects %s selection and keeps the original installable archive', async deliveryFormat => {
    const { c } = await reviewed()
    Object.assign(c.parameters, { deliveryFormat, archiveContents: ['report'] })
    await f.stages.prepare(c, 'deliver')
    const { receipt } = await f.stages.export(c, c.executor, c.work.operationId, 'Ready')
    if (deliveryFormat === 'zip') {
      expect(receipt!.files).toHaveLength(1)
      expect(Object.keys(unzipSync(await f.files.verified(c, receipt!.files[0]))))
        .toEqual(['package.tgz', 'reports/verification.json', 'reports/code-review.json'])
    } else expect(receipt!.files.map(x => x.kind)).toEqual(['package', 'source', 'test', 'report', 'report'])
  })
  it.each(['archive', 'package', 'report'] as const)('checks the delivered %s again on retry and collection', async kind => {
    const { c } = await reviewed(), id = c.work.operationId
    await f.stages.prepare(c, 'deliver')
    const first = await f.stages.export(c, c.executor, id, 'Original receipt')
    const file = first.receipt!.files.find(item => item.kind === kind)!
    const original = f.memory.get(file.path)!
    f.memory.set(file.path, Buffer.alloc(original.length))
    const retry = () => f.stages.export(c, c.executor, id, 'Retry')
    await expect(retry()).rejects.toMatchObject({ code: 'sealed_file_changed' })
    const adapter = new FileExport(f.stages, f.store)
    await expect(adapter.reconcile(c)).rejects.toMatchObject({ code: 'sealed_file_changed' })
    await expect(adapter.collect(c)).rejects.toMatchObject({ kind: 'pipeline_output_rejected', code: 'sealed_file_changed' })
    f.memory.delete(file.path)
    await expect(retry()).rejects.toMatchObject({ code: 'sealed_file_missing' })
    expect(f.memory.has(file.path)).toBe(false)
    f.memory.set(file.path, original)
    expect((await retry()).outputs).toEqual(first.outputs)
  })
  it('rechecks sealed test output on a duplicate verification callback', async () => {
    const { verify, log } = await reviewed()
    f.memory.set(log, Buffer.from('Bad result'))
    await expect(f.stages.submitVerification(verify, verify.executor, verify.work.operationId))
      .rejects.toMatchObject({ code: 'sealed_file_changed' })
    await expect(new FileVerify(f.stages, f.store).collect(verify)).rejects.toMatchObject({ code: 'sealed_file_changed' })
  })
  it.each(['roundId', 'instanceId', 'runId', 'generation', 'inputDigest'] as const)(
    'rejects a complete set of earlier evidence with a different %s', async field => {
      const { c } = await reviewed()
      const work = { ...c.work, [field]: field === 'generation' ? 2 : field === 'inputDigest' ? 'f'.repeat(64) : randomUUID() }
      await expect(f.stages.readiness({ ...c, work })).rejects.toMatchObject({ code: 'file_evidence_superseded' })
    })
  it('rejects a complete set of evidence from a different case in the same project', async () => {
    const { c } = await reviewed()
    const other = await f.store.cases.save({ ...f.row, id: randomUUID() })
    await expect(f.stages.readiness({ ...c, context: other.id, subjects: [f.store.version(other)] }))
      .rejects.toMatchObject({ code: 'file_evidence_superseded' })
  })
  it('checks that the final review was issued by its referenced operation', async () => {
    const { c } = await reviewed()
    const review = c.inputs.review
    if (review.kind !== 'evidence') throw Error('Expected review evidence')
    review.value.producerOperationId = randomUUID()
    await expect(f.stages.readiness(c)).rejects.toMatchObject({ code: 'file_evidence_invalid' })
  })

  it.each(['implementation', 'verify', 'review-verify'])('requires the current %s reference even for the same head', async node => {
    const { c } = await reviewed()
    await f.stages.prepare(c, 'deliver')
    const previous = f.completed.get(node)!
    f.completed.set(node, { ...previous, producerOperationId: randomUUID() })
    await expect(f.stages.readiness(c)).rejects.toMatchObject({ code: 'file_evidence_superseded' })
    await expect(f.stages.export(c, c.executor, c.work.operationId, 'Stale receipt'))
      .rejects.toMatchObject({ code: 'file_evidence_superseded' })
    expect(await f.store.collect(c)).toBeNull()
    expect([...f.memory.keys()].some(path => path.includes('/delivery/'))).toBe(false)
  })
  it('rejects a verification issued for a different candidate operation', async () => {
    const previous = await reviewed(), next = await reviewed()
    next.c.inputs.verification = previous.c.inputs.verification
    await expect(f.stages.readiness(next.c)).rejects.toMatchObject({ code: 'file_evidence_superseded' })
  })
  it('checks current inputs again if review changes during the export', async () => {
    const { c } = await reviewed()
    await f.stages.prepare(c, 'deliver')
    const copy = f.files.copy.bind(f.files)
    jest.spyOn(f.files, 'copy').mockImplementationOnce(async (...args) => {
      const result = await copy(...args)
      f.completed.delete('review-verify')
      return result
    })
    await expect(f.stages.export(c, c.executor, c.work.operationId, 'Interrupted export'))
      .rejects.toMatchObject({ code: 'file_evidence_superseded' })
    expect(await f.store.collect(c)).toBeNull()
  })
  it('concurrent callbacks reuse one sealed receipt, with no writes on later observation', async () => {
    const { c } = await reviewed(), id = c.work.operationId
    await f.stages.prepare(c, 'deliver')
    const submit = () => f.stages.export(c, c.executor, id, 'One delivery')
    const [one, two] = await Promise.all([submit(), submit()])
    expect(two.outputs).toEqual(one.outputs)
    const writes = jest.spyOn(f.files, 'put')
    const adapter = new FileExport(f.stages, f.store)
    expect(await adapter.collect(c)).toEqual(one.outputs)
    expect((await submit()).outputs).toEqual(one.outputs)
    await expect(adapter.collect({ ...c, inputs: {} })).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(writes).not.toHaveBeenCalled()
  })
  it('keeps access and transport errors distinct from confirmed invalid files', async () => {
    const { c } = await reviewed()
    await f.stages.prepare(c, 'deliver')
    await f.stages.export(c, c.executor, c.work.operationId, 'Original')
    const collect = () => new FileExport(f.stages, f.store).collect(c)
    const unavailable = Error('service unavailable')
    jest.spyOn(f.files, 'read').mockRejectedValueOnce(unavailable)
    await expect(collect()).rejects.toBe(unavailable)
    f.revoke()
    await expect(collect()).rejects.toThrow('project_denied')
  })
  it('reads package-only v1 history without rewriting receipts or relaxing the new export schema', async () => {
    const c = f.context(), id = c.work.operationId, root = operationRoot(f.row.id, id)
    await f.store.begin(c, 'deliver')
    const pack = await f.files.put(c, `${root}/delivery/archive.tgz`, Buffer.from('original'))
    const receipt = { schemaVersion: 1, operationId: id, candidateDigest: digest('candidate'),
      acceptance: 'agent-report-only', summary: 'Archived', files: [pack], verification: digest('verification'), review: digest('review') }
    expect(deliverySchema.safeParse(receipt).success).toBe(false)
    const file = await f.files.putJson(c, `${root}/sealed/delivery.json`, receipt)
    await f.store.operations.update(id, { outputs: { delivery: { schemaRef: refs.deliverySchema, file } } })
    const saved = await f.store.delivery(c, id)
    expect(saved.receipt.files).toEqual([{ ...pack, kind: 'package' }])
    expect(saved.reference.digest).toBe(file.sha256)
    expect(await f.store.read(c, saved.reference)).toEqual(receipt)
    expect((await f.store.collect(c))?.delivery).toEqual(saved.reference)
    const [card] = await deliveryCards(f.store, f.scope, id)
    expect(card.content?.[0]).toMatchObject({ files: [{ title: 'archive.tgz' }] })
    const view = new FileDeliveryView(f.store)
    const host = Object.assign({} as XpertResolvedViewHostContext, { ...f.actor, hostType: 'agent', hostId: c.executor.xpertId,
      runtimeScope: { projectId: f.projectId } })
    expect((await view.getViewData(host, DELIVERY_VIEW, { selectionId: id })).items)
      .toMatchObject([{ path: 'archive.tgz', kind: 'package', targetId: id + ':0' }])
    f.memory.delete(pack.path)
    await expect(deliveryCards(f.store, f.scope, id)).rejects.toMatchObject({ code: 'sealed_file_missing' })
    await expect(new FileExport(f.stages, f.store).collect(c).catch(isProjectPipelineOutputRejection)).resolves.toBe(true)
  })

  it('keeps file targets stable across card blocks, list pages and same-name downloads', async () => {
    const c = f.context(), id = c.work.operationId, root = operationRoot(f.row.id, id)
    await f.store.begin(c, 'deliver')
    const files = []
    for (let i = 0; i <= 100; i++) {
      const file = await f.files.put(c, `${root}/delivery/files/part-${i}/index.js`, Buffer.from(String(i)))
      files.push({ ...file, kind: 'source' })
    }
    const receipt = { schemaVersion: 1, operationId: id, candidateDigest: digest('candidate'),
      acceptance: 'agent-report-only', summary: 'Multiple directories', files, verification: digest('verification'), review: digest('review') }
    const file = await f.files.putJson(c, `${root}/sealed/delivery.json`, receipt)
    await f.store.operations.update(id, { outputs: { delivery: { schemaRef: refs.deliverySchema, file } } })
    const [card] = await deliveryCards(f.store, f.scope, id)
    expect(card.content?.[1]).toMatchObject({ kind: 'file-list', files: [{ title: 'files/part-100/index.js', file: { targetId: id + ':100' } }] })
    const view = new FileDeliveryView(f.store)
    const host = Object.assign({} as XpertResolvedViewHostContext, { ...f.actor, hostType: 'agent', hostId: c.executor.xpertId,
      runtimeScope: { projectId: f.projectId } })
    const last = await view.getViewData(host, DELIVERY_VIEW, { selectionId: id, page: 6 })
    expect(last).toMatchObject({ page: 6, pageSize: 20, total: 101,
      items: [{ path: 'files/part-100/index.js', targetId: id + ':100', sha256: bytesHash(Buffer.from('100')) }] })
    const request = { fileKey: 'delivery-file', purpose: 'download' as const, targetId: last.items[0].targetId }
    expect((await view.resolveViewFile(host, DELIVERY_VIEW, request)).reference.filePath).toBe(files[100].path)
    f.revoke()
    await expect(view.resolveViewFile(host, DELIVERY_VIEW, request)).rejects.toThrow('project_denied')
  })
  it('presents every sealed deliverable with authorized file handles', async () => {
    const { c, value } = await reviewed(); await f.stages.prepare(c, 'deliver')
    const exported = await f.stages.export(c, c.executor, c.work.operationId, 'Ready to download')
    expect(exported.receipt!.files.map(file => file.kind)).toEqual(['archive', 'package', 'source', 'test', 'report', 'report'])
    const cards = await deliveryCards(f.store, f.scope, c.work.operationId)
    expect(cards[0].open).toEqual({ target: 'workbench.view', viewKey: DELIVERY_VIEW_KEY, selectionId: c.work.operationId })
    const host = Object.assign({} as XpertResolvedViewHostContext, { ...f.actor, hostType: 'agent', hostId: c.executor.xpertId,
      runtimeScope: { projectId: f.projectId } })
    const view = new FileDeliveryView(f.store)
    const [manifest] = view.getViewManifests(host, 'agent.workbench')
    expect(manifest).toMatchObject({ key: DELIVERY_VIEW, workbench: { openMode: 'on-demand', menu: { enabled: false } },
      fileAccess: { purposes: ['download', 'preview'] },
      view: { type: 'remote_component', component: { entry: 'delivery-files', isolation: 'iframe' } } })
    expect(view.getViewManifests({ ...host, runtimeScope: undefined }, 'agent.workbench')).toEqual([])
    const selectionId = c.work.operationId
    const detail = await view.getViewData(host, DELIVERY_VIEW, { selectionId })
    expect(detail.meta).toMatchObject({ operationId: selectionId, acceptance: 'agent-report-only', summary: 'Ready to download' })
    expect(detail.items.map(file => file.sha256)).toEqual(exported.receipt!.files.map(file => file.sha256))
    expect(JSON.stringify(detail.items)).not.toContain('.loopfactory/')
    expect(detail.items.map(file => file.path)).toEqual(exported.receipt!.files.map(file => file.path.split('/delivery/')[1]))
    const missing = { status: 404, response: { code: 'CODING_DELIVERY_NOT_FOUND' } }
    await expect(view.getViewData(host, DELIVERY_VIEW, { selectionId: randomUUID() })).rejects.toMatchObject(missing)
    const request = { fileKey: 'delivery-file', targetId: `${c.work.operationId}:0`, purpose: 'download' as const }
    const file = await view.resolveViewFile(host, DELIVERY_VIEW, request)
    expect(file.size).toBe(exported.receipt!.files[0].bytes)
    expect(file.fileName).toBe('package-delivery.zip')
    for (const index of ['', ' ', '01', '1.0', '1e0', '-1', '232', '6', '0:1']) {
      await expect(view.resolveViewFile(host, DELIVERY_VIEW, { ...request, targetId: selectionId + ':' + index })).rejects.toMatchObject(missing)
    }
    await expect(view.resolveViewFile({ ...host, runtimeScope: { ...host.runtimeScope!, projectId: randomUUID() } }, DELIVERY_VIEW, request)).rejects.toThrow()
  })

  it('distinguishes missing or changed delivery files from permission and storage errors in the View', async () => {
    const { c } = await reviewed()
    await f.stages.prepare(c, 'deliver')
    const selectionId = c.work.operationId
    const exported = await f.stages.export(c, c.executor, selectionId, 'Ready to download')
    const host = Object.assign({} as XpertResolvedViewHostContext, { ...f.actor, hostType: 'agent', hostId: c.executor.xpertId,
      runtimeScope: { projectId: f.projectId } })
    const view = new FileDeliveryView(f.store)
    const request = { fileKey: 'delivery-file', targetId: selectionId + ':0', purpose: 'download' as const }
    const missing = { status: 404, response: { code: 'CODING_DELIVERY_NOT_FOUND' } }
    const getFile = () => view.resolveViewFile(host, DELIVERY_VIEW, request)
    const getList = () => view.getViewData(host, DELIVERY_VIEW, { selectionId })
    const changed = { status: 409, response: { code: 'CODING_EVIDENCE_IDENTITY_MISMATCH' } }
    const path = exported.receipt!.files[0].path, bytes = f.memory.get(path)!
    for (const length of [bytes.length, bytes.length - 1, bytes.length + 1]) {
      f.memory.set(path, Buffer.alloc(length))
      await expect(getFile()).rejects.toMatchObject(changed)
    }
    f.memory.delete(path)
    await expect(getFile()).rejects.toMatchObject(missing)
    f.memory.set(path, bytes)
    await expect(getFile()).resolves.toMatchObject({ size: bytes.length })

    const receipt = `${operationRoot(f.row.id, selectionId)}/sealed/delivery.json`
    const original = f.memory.get(receipt)!
    f.memory.set(receipt, Buffer.alloc(original.length))
    await expect(getList()).rejects.toMatchObject(changed)
    await expect(getFile()).rejects.toMatchObject(changed)
    f.memory.delete(receipt)
    await expect(getList()).rejects.toMatchObject(missing)
    await expect(getFile()).rejects.toMatchObject(missing)
    f.memory.set(receipt, original)
    for (const error of [new HttpException('denied', 403), Error('storage unavailable')]) {
      jest.spyOn(f.store, 'delivery').mockRejectedValueOnce(error)
      await expect(getList()).rejects.toBe(error)
      jest.spyOn(f.files, 'verified').mockRejectedValueOnce(error)
      await expect(getFile()).rejects.toBe(error)
    }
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
    const target = { bindingId: 'codex', provider: 'loopfactory-codex', revision: '1', reference: 'codex' }
    await f.store.operations.update(dispatch.work.operationId, { runtimeScope: caller, runtimeBinding: { version: 1, target,
      contribution: { id: 'fixture', contractVersion: 1, source: { kind: 'builtin', scopeKey: 'system:global' } } } })
    const output = await f.store.seal(dispatch, { dispatch: { schemaRef: refs.dispatchSchema, value: { schemaVersion: 1,
      operationId: dispatch.work.operationId, invocationId, taskId, executionId, summary: 'delegated' } } })
    const c = f.context({ dispatch: { kind: 'evidence', value: output.dispatch } })
    const current: AgentInvocation = { id: invocationId, status: 'running', revision: 1,
      scope: { ...f.actor, projectId: f.projectId, conversationId: caller.conversationId, parentExecutionId: caller.executionId,
        callerAgentKey: caller.agentKey, workspaceId: caller.workspaceId, callerXpertId: caller.xpertId },
      request: { target: { ...target, configuration: {} }, callId: 'fixture', input: { prompt: 'Implement' } },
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

it('refreshes implementation choices when a system adapter is installed or removed', () => {
  const source = { id: 'fixture.profile', contractVersion: 1 as const, agent: 'fixture', sourceId: 'fixture',
    runtime: { provider: 'fixture', reference: 'profile' }, label: { en_US: 'Fixture', zh_Hans: '测试来源' },
    handoff: { schema: 'loopfactory.files' as const, version: 1 as const } }
  const available: (typeof source)[] = []
  const contribution = new FileDeliveryContribution({ formSources: () => available })
  const choices = () => contribution.forms[0].parameters.find(item => item.key === 'codingSource')
  const automatic = { value: 'auto', label: expect.objectContaining({ zh_Hans: '自动选择 · 沙箱' }) }
  expect(choices()).toMatchObject({ options: [automatic] })
  available.push(source)
  expect(choices()).toMatchObject({ options: [automatic, { value: source.id, label: source.label }] })
  available.pop()
  expect(choices()).toMatchObject({ options: [automatic] })
})

it('declares one retryable implementation operation with reusable review ports', () => {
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
  expect(fileConfiguration.binding.templateRef).toBe('loopfactory.package-local@1.1.0')
  expect(fileConfiguration.template.roundPolicy.entryNodeKey).toBe('implementation')
  expect(fileConfiguration.template.nodes.some(node => node.key === 'dispatch')).toBe(false)
  expect(fileConfiguration.template.nodes.find(node => node.key === 'implementation')).toMatchObject({
    kind: 'work', executorSlot: 'developer', operationRef: refs.implementationOperation,
    inputBindings: { requirement: { from: 'subject' } }, outputPorts: { candidate: refs.candidateSchema }
  })
  expect(fileDescriptors.find(descriptor => descriptor.ref === refs.implementationOperation)).toMatchObject({
    kind: 'operation', retry: 'after_confirmed_failure', idempotency: 'keyed_receipt', effects: 'isolated_write'
  })
  expect(fileConfiguration.binding.limits?.maxTechnicalAttemptsPerNode).toBe(2)
  expect(candidateManifestSchema.safeParse({ operationId: randomUUID(), files: [] }).success).toBe(false)
  expect(bytesHash(Buffer.from('candidate'))).toHaveLength(64)
})
