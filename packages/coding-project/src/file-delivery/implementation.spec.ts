import { randomUUID } from 'node:crypto'
import { ArtifactsRuntimeCapability, type ArtifactsApi, AgentRuntimeFactoryCapability, ProjectPipelinesRuntimeCapability, ProjectTasksRuntimeCapability, isProjectPipelineOutputRejection,
  type AgentInvocation, type ProjectPipelineAssistantContext } from '@xpert-ai/plugin-sdk'
import { fileFixture, postgresFixture } from './delivery.fixture'
import { FileImplementation } from './implementation'
import { operationRoot } from './store'
import { bytesHash } from './files'
import { refs, candidateSchema, MAX_REVIEW_BYTES } from './contracts'
import { FileImplementationOperation, FileImplementationSubscription, FileReviewInput } from './adapters'
import { codingIntegrations } from './runtime-handoff'
import { projectDelivery, resolveSource } from './project-exports'

const database = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
describe.each(database ? ['sqljs', 'postgres'] : ['sqljs'])('CLI candidate provenance (%s)', engine => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  let pg: Awaited<ReturnType<typeof postgresFixture>> | undefined
  beforeAll(async () => { if (engine === 'postgres' && database) pg = await postgresFixture(database) })
  afterAll(async () => { await pg?.close() })
  beforeEach(async () => { f = await fileFixture(pg?.db) })
  afterEach(async () => { if (!pg) await f.db.destroy() })
  async function setup(extension = false, head = 'module.exports = 1\n', operation?: ProjectPipelineAssistantContext) {
    const dispatch = operation ?? f.context()
    if (!operation) await f.store.begin(dispatch, 'dispatch')
    const invocationId = randomUUID(), directory = extension ? `external-evidence/${invocationId}` : `.agent-invocations/${invocationId}`
    const root = `${operationRoot(f.row.id, dispatch.work.operationId)}/work`
    const scope = { ...f.actor, projectId: f.projectId, xpertId: dispatch.executor.xpertId, workspaceId: dispatch.executor.workspaceId,
      executionId: dispatch.executor.executionId, conversationId: dispatch.executor.conversationId, agentKey: 'developer' }
    const input = { operationId: dispatch.work.operationId, taskId: randomUUID(), executionId: randomUUID() }
    let c = dispatch
    if (!operation) {
      await f.store.operations.update(dispatch.work.operationId, { runtimeScope: scope })
      const receipt = await f.store.seal(dispatch, { dispatch: { schemaRef: refs.dispatchSchema, value: {
        schemaVersion: 1, ...input, invocationId, summary: 'delegated' } } })
      c = f.context({ dispatch: { kind: 'evidence', value: receipt.dispatch } })
    }
    const source = await f.files.put(c, `${root}/index.js`, Buffer.from(head))
    const pack = await f.files.put(c, `${root}/package.tgz`, Buffer.from('original-package'))
    const bundle = await f.files.putJson(c, `${root}/review-bundle.json`, { requestId: randomUUID(), repository: 'fixture', title: 'Candidate',
      baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), instructions: '',
      files: [{ filename: 'index.js', status: 'added', additions: 1, deletions: 0, patch: '@@ -0,0 +1 @@\n+' + head }],
      sources: [{ path: 'index.js', base: null, head }] })
    const manifest = { schemaVersion: 1, operationId: dispatch.work.operationId, summary: 'Implementation done',
      files: [{ ...source, path: 'index.js', kind: 'source' }, { ...pack, path: 'package.tgz', kind: 'package' }],
      reviewBundle: { ...bundle, path: 'review-bundle.json' } }
    const candidate = await f.files.putJson(c, `${directory}/candidate.json`, manifest)
    const report = await f.files.put(c, `${directory}/report.md`, Buffer.from('Implemented and tested'))
    const witnessed = { ...report, path: 'report.md' }
    const invocation: AgentInvocation = { id: invocationId, status: 'succeeded', revision: 1,
      scope: { ...f.actor, projectId: scope.projectId, workspaceId: scope.workspaceId, conversationId: scope.conversationId,
        callerXpertId: scope.xpertId, parentExecutionId: scope.executionId, callerAgentKey: scope.agentKey },
      handle: { sessionId: invocationId, runId: invocationId },
      request: { target: { bindingId: 'codex', provider: 'loopfactory-codex', revision: '1', reference: 'codex', configuration: {} }, callId: 'fixture', input: { prompt: 'Implement' } },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      controlEvidence: { version: 1, source: 'provider', subject: { kind: 'invocation', id: invocationId }, scope: 'operation', state: 'settled',
        outcome: 'succeeded', sessionId: invocationId, runId: invocationId, receiptKey: invocationId, observedAt: new Date().toISOString() },
      result: { text: 'done', data: { invocationId, executionDirectory: `/workspace/${directory}`, decision: 'completed', summary: 'Done',
        artifacts: [witnessed, { ...candidate, path: 'candidate.json' }] } } }
    {
      if (extension) invocation.request.target = { bindingId: randomUUID(), provider: 'unseen-runtime', revision: 'r2', reference: 'new-profile', configuration: {} }
      const { configuration, ...target } = invocation.request.target
      const contribution = { id: extension ? 'unseen-source' : 'loopfactory-codex-files', contractVersion: 1 as const,
        source: { kind: 'plugin' as const, scopeKey: 'system:global', pluginName: extension ? 'synthetic-adapter' : '@xpert-ai/plugin-loopfactory', pluginVersion: '1.0.0' } }
      if (!operation) await f.store.operations.update(dispatch.work.operationId, { runtimeBinding: { version: 1, target, contribution } })
      f.capabilities.register(codingIntegrations, { projectSource: () => undefined, sources: async () => [], pin: () => {
        if (!operation) throw Error('must_not_repin')
        return contribution
      },
        readHandoff: (actor, pin, observed) => {
          expect(actor).toEqual(f.actor); expect(pin).toEqual(contribution); expect(observed.id).toBe(invocationId)
          return { invocationId, directory, decision: 'completed', summary: 'External receipt',
            artifacts: [witnessed, { ...candidate, path: 'candidate.json' }] }
        } })
    }
    const inspect = jest.fn(async (_id: string) => invocation), cancel = jest.fn(async () => invocation)
    const start = jest.fn(async () => { throw Error('must_not_start') })
    f.capabilities.register(AgentRuntimeFactoryCapability, { createScopedApi: () => ({
      inspect, start, cancel, respond: async () => { throw Error('unused') } }) })
    return { c, dispatch, scope, input, invocation, witnessed, inspect, cancel, start, manifest, source, pack, bundle, candidate, directory, adapter: new FileImplementationSubscription(f.implementation) }
  }
  async function attempt(previous?: ProjectPipelineAssistantContext, head?: string) {
    const c = f.context({ requirement: { kind: 'subjects', value: f.base.subjects } })
    if (previous) {
      c.work.nodeInstanceId = previous.work.nodeInstanceId
      c.executor.xpertId = previous.executor.xpertId
    }
    c.executor.executionId = c.work.operationId
    const adapter = new FileImplementationOperation(f.stages, f.implementation)
    const prepared = await adapter.prepare(c)
    expect(prepared.context).toMatchObject({ fileDelivery: { operationId: c.work.operationId, phase: 'implementation' } })
    const task = await setup(false, head, c)
    const { taskId, executionId } = task.input
    const executions = [{ id: executionId, taskId, invocationId: task.invocation.id }]
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => ({ executions }) })
    const register = (input = task.input) => f.implementation.register(c, task.scope, input, { inspect: task.inspect })
    return { ...task, adapter, register, executions }
  }

  it('fails closed without a bound invocation API even if a background factory exists', async () => {
    const s = await attempt()
    await expect(f.implementation.register(s.c, s.scope, s.input, undefined))
      .rejects.toMatchObject({ code: 'file_invocation_api_unavailable' })
    expect(s.inspect).not.toHaveBeenCalled()
    expect(await f.implementation.registered(f.scope, s.scope)).toBe(false)
    expect(s.start).not.toHaveBeenCalled()
  })

  it('uses only the bound inspector and rejects a receipt from a different conversation', async () => {
    const s = await attempt()
    const inspect = jest.fn(async () => ({ ...s.invocation, scope: { ...s.invocation.scope, conversationId: randomUUID() } }))
    await expect(f.implementation.register(s.c, s.scope, s.input, { inspect }))
      .rejects.toMatchObject({ code: 'file_runtime_scope_mismatch' })
    expect(inspect).toHaveBeenCalledWith(s.invocation.id)
    expect(s.inspect).not.toHaveBeenCalled()
    expect(await f.implementation.registered(f.scope, s.scope)).toBe(false)
  })

  it.each([
    ['missing-operation', 'file_candidate_operation_invalid'],
    ['wrong-operation', 'file_candidate_invalid'],
    ['malformed', 'file_candidate_json_invalid'],
    ['invalid-files', 'file_candidate_invalid']
  ])('rejects a settled, receipt-bound %s manifest without starting new work', async (kind, code) => {
    const s = await attempt()
    await s.register()
    const body = Buffer.from(kind === 'malformed' ? '{' : JSON.stringify({ ...s.manifest,
      ...(kind === 'invalid-files' ? { files: [] } : { operationId: kind === 'missing-operation' ? undefined : randomUUID() }) }))
    f.memory.set(s.candidate.path, body)
    s.candidate.sha256 = bytesHash(body)
    s.candidate.bytes = body.length
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ kind: 'pipeline_output_rejected', code })
    f.failedNodes.add(s.c.work.nodeInstanceId)
    await expect(s.adapter.reconcile(s.c)).resolves.toBeNull()
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
    expect(await f.store.collect(s.c)).toBeNull()
  })

  it('keeps a manifest with an unconfirmed digest observable even when its JSON is invalid', async () => {
    const s = await attempt()
    await s.register()
    f.memory.set(s.candidate.path, Buffer.from('{'))
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ name: 'FileDeliveryError', code: 'sealed_file_changed' })
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  function pinBundle(s: Awaited<ReturnType<typeof attempt>>, data: Buffer) {
    f.memory.set(s.bundle.path, data)
    const reviewBundle = { ...s.manifest.reviewBundle, bytes: data.length, sha256: bytesHash(data) }
    const manifest = Buffer.from(JSON.stringify({ ...s.manifest, reviewBundle }))
    f.memory.set(s.candidate.path, manifest)
    s.candidate.sha256 = bytesHash(manifest)
    s.candidate.bytes = manifest.length
  }

  it.each([
    ['oversized field', 'file_review_bundle_invalid'],
    ['malformed JSON', 'file_review_bundle_invalid'],
    ['invalid schema', 'file_review_bundle_invalid'],
    ['oversized declaration', 'file_review_bundle_too_large'],
    ['duplicate sources', 'file_review_sources_invalid'],
    ['missing source', 'file_review_sources_invalid'],
    ['orphan source', 'file_review_sources_invalid'],
    ['duplicate files', 'file_review_bundle_invalid']
  ])('rejects a confirmed review bundle with %s in the 1.1 operation without replay', async (kind, code) => {
    const s = await attempt(undefined, kind === 'oversized field' ? 'x'.repeat(500_001) : undefined)
    await s.register()
    if (kind === 'malformed JSON') pinBundle(s, Buffer.from('{'))
    if (kind === 'invalid schema') pinBundle(s, Buffer.from('{}'))
    if (kind === 'oversized declaration') pinBundle(s, Buffer.alloc(MAX_REVIEW_BYTES + 1))
    if (kind === 'missing source' || kind === 'orphan source') {
      const original = await f.files.reviewBundle(s.c, s.bundle)
      const sources = kind === 'missing source' ? [] : original.sources.map(item => ({ ...item, path: 'other.js' }))
      pinBundle(s, Buffer.from(JSON.stringify({ ...original, sources })))
    }
    if (kind === 'duplicate sources' || kind === 'duplicate files') {
      const original = await f.files.reviewBundle(s.c, s.bundle)
      const port = kind === 'duplicate sources' ? 'sources' : 'files'
      pinBundle(s, Buffer.from(JSON.stringify({ ...original, [port]: [...original[port], ...original[port]] })))
    }
    const failure = await s.adapter.collect(s.c).catch((error: unknown) => error)
    expect(isProjectPipelineOutputRejection(failure)).toBe(true)
    expect(failure).toMatchObject({ code })
    f.failedNodes.add(s.c.work.nodeInstanceId)
    await expect(s.adapter.reconcile(s.c)).resolves.toBeNull()
    expect(await f.store.collect(s.c)).toBeNull()
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it.each(['digest', 'missing', 'read error'])('keeps an unconfirmed review bundle observable on %s', async reason => {
    const s = await attempt()
    await s.register()
    const original = f.memory.get(s.bundle.path)!
    const transport = new SyntaxError('storage response was truncated')
    if (reason === 'digest') f.memory.set(s.bundle.path, Buffer.alloc(original.length))
    if (reason === 'missing') f.memory.delete(s.bundle.path)
    if (reason === 'read error') {
      const read = f.files.read.bind(f.files)
      jest.spyOn(f.files, 'read').mockImplementation(async (c, path, limit) => {
        if (path === s.bundle.path) throw transport
        return read(c, path, limit)
      })
    }
    const error = await s.adapter.collect(s.c).catch((cause: unknown) => cause)
    expect(isProjectPipelineOutputRejection(error)).toBe(false)
    if (reason === 'read error') expect(error).toBe(transport)
    else expect(error).toMatchObject({ code: reason === 'missing' ? 'sealed_file_missing' : 'sealed_file_changed' })
    expect(await f.store.collect(s.c)).toBeNull()
    f.memory.set(s.bundle.path, original)
    jest.restoreAllMocks()
    expect(await s.adapter.collect(s.c)).toHaveProperty('candidate')
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it.each(['verified', 'unbound', 'changed'])('checks the declared report before sealing (%s)', async mode => {
    const a = await attempt()
    const path = 'evidence/implementation.md'
    a.witnessed.path = path
    await f.files.put(a.c, `${a.directory}/${path}`, Buffer.from('Implemented and tested'))
    if (!a.invocation.result) throw Error('Missing result')
    if (mode !== 'unbound') a.invocation.request.input.delivery = { mode: 'files', paths: ['candidate.json'], reportPath: path }
    a.invocation.result.report = { status: 'completed', path, sha256: mode === 'changed' ? '0'.repeat(64) : a.witnessed.sha256 }
    await a.register()
    if (mode === 'verified') expect(await a.adapter.collect(a.c)).toBeTruthy()
    else await expect(a.adapter.collect(a.c)).rejects.toMatchObject({ code: 'file_implementation_report_missing' })
    expect(a.start).not.toHaveBeenCalled()
  })

  it('preserves a confirmed missing report as a specific retryable rejection', async () => {
    const a = await attempt()
    await a.register()
    const proof = a.invocation.controlEvidence
    if (proof?.source !== 'provider' || proof.state !== 'settled') throw Error('Missing provider proof')
    a.invocation.status = proof.outcome = 'failed'
    a.invocation.error = 'Coding CLI exited with code 0 but handoff file report.md is missing (ENOENT).'
    delete a.invocation.result
    await expect(a.adapter.collect(a.c)).rejects.toMatchObject({
      kind: 'pipeline_output_rejected', code: 'file_handoff_report_missing'
    })
    expect(await a.adapter.reconcile(a.c)).toBeNull()
  })

  it('retries a confirmed CLI failure in the same run, round and node with a new task and candidate', async () => {
    const first = await attempt()
    await first.register()
    const proof = first.invocation.controlEvidence
    if (proof?.source !== 'provider' || proof.state !== 'settled') throw Error('Missing provider proof')
    first.invocation.status = proof.outcome = 'failed'
    delete first.invocation.result
    await expect(first.adapter.collect(first.c)).rejects.toMatchObject({
      kind: 'pipeline_output_rejected', code: 'file_implementation_failed'
    })
    expect(await first.adapter.reconcile(first.c)).toBeNull()
    const next = await attempt(first.c)
    expect(next.c.work).toEqual({ ...first.c.work, operationId: next.c.work.operationId })
    expect(next.input.operationId).not.toBe(first.input.operationId)
    expect(next.c.executor.conversationId).not.toBe(first.c.executor.conversationId)
    expect(await f.implementation.registered(f.scope, next.scope)).toBe(false)
    await expect(f.implementation.register(next.c, first.scope, next.input, { inspect: first.inspect })).rejects.toMatchObject({ code: 'file_producer_mismatch' })
    await next.register()
    const outputs = await next.adapter.collect(next.c)
    expect(Object.keys(outputs)).toEqual(['candidate'])
    const candidate = candidateSchema.parse(await f.store.read(next.c, outputs.candidate))
    expect(candidate).toMatchObject({ operationId: next.input.operationId, invocationId: next.invocation.id })
    const review = f.context({ candidate: { kind: 'evidence', value: outputs.candidate } })
    expect(await new FileReviewInput(f.stages, f.store).execute(review)).toMatchObject({ status: 'succeeded' })
    const original = await f.store.operation(first.c, first.input.operationId)
    expect(original.runtimeBinding).toMatchObject({ dispatch: { ...first.input, invocationId: first.invocation.id } })
    expect(original.outputs).toBeNull()
    expect(first.start).not.toHaveBeenCalled()
    expect(next.start).not.toHaveBeenCalled()
  })

  it('keeps one immutable registration even under concurrent attempts to replace it', async () => {
    const s = await attempt()
    const other = { ...s.input, taskId: randomUUID(), executionId: randomUUID() }
    const otherInvocation = { ...s.invocation, id: randomUUID() }
    s.executions.push({ id: other.executionId, taskId: other.taskId, invocationId: otherInvocation.id })
    s.inspect.mockImplementation(async (id: string) => id === otherInvocation.id ? otherInvocation : s.invocation)
    const results = await Promise.allSettled([s.register(), s.register(other)])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find(r => r.status === 'rejected')).toMatchObject({ reason: { code: 'file_dispatch_already_registered' } })
    const winner = results[0].status === 'fulfilled' ? s.input : other
    expect(await s.register(winner)).toMatchObject({ registered: true, ...winner })
    expect(await f.implementation.registered(f.scope, s.scope)).toBe(true)
    expect((await f.store.operation(s.c, s.input.operationId)).outputs).toBeNull()
    expect(s.start).not.toHaveBeenCalled()
  })

  async function coordinatorOnly() {
    const s = await attempt()
    const { work, executor } = s.c
    const parent = { id: randomUUID(), taskId: randomUUID(), sourceKey: work.operationId,
      createdById: f.actor.userId, xpertId: executor.xpertId, conversationId: executor.conversationId,
      agentExecutionId: executor.executionId, status: 'succeeded', completedAt: new Date() }
    const graph = { projectId: f.projectId, diagnostics: [], executions: [parent] }
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => graph })
    const api = f.capabilities.require(ProjectPipelinesRuntimeCapability)
    const read = api.graph.bind(api)
    jest.spyOn(api, 'graph').mockImplementation(async (...args) => {
      const result = await read(...args)
      const node = result.nodes.find(n => n.id === work.nodeInstanceId)!
      node.taskIds = [parent.taskId]
      node.executionIds = [parent.id]
      return result
    })
    return { ...s, parent, graph }
  }

  async function missingProjectDispatch() {
    const source = 'loopfactory-codex-files', pluginName = 'fixture.project'
    f.base.parameters.codingSource = source
    f.capabilities.register(codingIntegrations.id, {
      sources: async () => [{ descriptor: { id: source, runtime: { provider: 'fixture', reference: 'fixture' } } }],
      pin: () => ({ id: source }), projectSource: () => pluginName
    })
    const s = await coordinatorOnly()
    const { c, invocation, parent, input } = s
    f.failedNodes.add(c.work.nodeInstanceId)
    const row = await f.store.operation(c, c.work.operationId)
    const { directory, delivery } = projectDelivery(row)
    const child = { id: input.executionId, taskId: input.taskId, createdById: f.actor.userId,
      conversationId: parent.conversationId, invocationId: invocation.id, dispatchRequestId: randomUUID(),
      dispatchState: 'submitted', status: 'succeeded', invocationStatus: 'succeeded' }
    const links = [child]
    Object.assign(parent, { status: 'failed', agentKey: s.scope.agentKey, delegations: links })
    const graph = { ...s.graph, executions: [parent, child] }
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => graph })
    invocation.request.dispatch = { version: 1, requestId: child.dispatchRequestId, sourceMessageId: 'origin',
      replyTo: { conversationId: parent.conversationId, threadId: 'original', xpertId: parent.xpertId, agentKey: s.scope.agentKey },
      projectTask: { projectId: f.projectId, projectTaskId: input.taskId, taskExecutionId: input.executionId,
        purpose: { type: 'implementation' }, specification: { digest: 'sha256:' + 'a'.repeat(64),
          specification: { version: 1, title: 'Implement', requirements: ['package'], steps: [] } } } }
    invocation.request.input.delivery = delivery
    const committed = new Map<string, Awaited<ReturnType<ArtifactsApi['readArtifactVersion']>>>()
    const paths = [...delivery.paths, delivery.reportPath]
    for (const path of paths) {
      const fileName = path.split('/').pop()!, artifactId = randomUUID(), mimeType = 'text/plain'
      const bytes = Buffer.from(fileName === 'result.json' ? JSON.stringify({ operationId: row.id }) :
        fileName === 'candidate.json' ? JSON.stringify(s.manifest) : 'Implemented and tested')
      await f.files.put(c, path, bytes)
      committed.set(path, { buffer: bytes, fileName, mimeType,
        artifact: { id: artifactId, ...f.actor, projectId: c.projectId, pluginName, kind: 'file', status: 'active',
          resourceType: 'agent-invocation-output', resourceId: invocation.id + ':' +
            bytesHash(Buffer.from(JSON.stringify({ mode: 'files', paths: [path] }))) },
        version: { id: randomUUID(), artifactId, versionNumber: 1, status: 'active', sha256: bytesHash(bytes), mimeType } })
    }
    const readArtifactVersion: ArtifactsApi['readArtifactVersion'] = async ref => {
      const item = [...committed.values()].find(x => x.artifact.id === ref.artifactId)
      if (!item || item.version.id !== ref.artifactVersionId || ref.purpose !== 'copy') throw Error('denied')
      return item
    }
    f.capabilities.register(ArtifactsRuntimeCapability.id, { readArtifactVersion })
    invocation.result = { text: 'completed', export: { mode: 'files', status: 'completed' },
      report: { status: 'completed', path: delivery.reportPath, sha256: bytesHash(committed.get(delivery.reportPath)!.buffer) },
      artifacts: paths.map(path => ({ id: committed.get(path)!.artifact.id, versionId: committed.get(path)!.version.id, paths: [path] })) }
    const target = invocation.request.target
    const catalog = f.capabilities.require(codingIntegrations)
    f.capabilities.register(codingIntegrations.id, { ...catalog, projectSource: () => pluginName,
      sources: async () => [{ descriptor: { id: source, runtime: target } }],
      readHandoff: (_actor: unknown, _pin: unknown, _invocation: unknown, verified: { artifacts: unknown[] }) => ({
        invocationId: invocation.id, directory, artifacts: verified.artifacts, decision: 'completed', summary: 'Recovered'
      }) })
    const options = [{ provider: target.provider, reference: target.reference, title: 'Implementation', toolName: 'tool', description: 'Test' }]
    const resolved = { ...target }
    const scoped = jest.fn(() => ({ inspect: s.inspect, start: s.start, cancel: s.cancel,
      listManaged: async () => options, resolveManaged: async () => resolved }))
    f.capabilities.register(AgentRuntimeFactoryCapability.id, { createScopedApi: scoped })
    return { ...s, child, links, graph, committed, paths, options, resolved, scoped }
  }

  it('recovers and seals the original project exports only on explicit reconcile, without replay', async () => {
    const s = await missingProjectDispatch()
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ code: 'file_dispatch_unconfirmed' })
    expect(s.scoped).not.toHaveBeenCalled()
    const output = await s.adapter.reconcile(s.c)
    expect(output).toHaveProperty('candidate')
    expect(s.scoped).toHaveBeenCalledWith(s.scope)
    expect(await f.store.operation(s.c, s.input.operationId)).toMatchObject({
      runtimeScope: s.scope, runtimeBinding: { dispatch: { ...s.input, invocationId: s.invocation.id } }
    })
    expect(await s.adapter.reconcile(s.c)).toEqual(output)
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it.each(['ambiguous', 'foreign-owner', 'wrong-request', 'wrong-parent', 'wrong-task', 'superseded',
    'running', 'wrong-source', 'denied', 'wrong-artifact', 'changed-package', 'not-failed'] as const)(
    'does not register, replay or seal an unproven project dispatch (%s)', async mode => {
      const s = await missingProjectDispatch()
      if (mode === 'ambiguous') s.links.push({ ...s.child, id: randomUUID() })
      if (mode === 'foreign-owner') s.child.createdById = randomUUID()
      if (mode === 'wrong-request') s.child.dispatchRequestId = randomUUID()
      if (mode === 'wrong-parent') s.invocation.scope.parentExecutionId = randomUUID()
      if (mode === 'wrong-task') s.invocation.request.dispatch!.projectTask!.taskExecutionId = randomUUID()
      if (mode === 'superseded') f.supersede()
      if (mode === 'running') s.invocation.status = 'running'
      if (mode === 'wrong-source') s.resolved.revision = 'changed'
      if (mode === 'denied') s.options.length = 0
      if (mode === 'wrong-artifact') s.committed.get(s.paths[0])!.artifact.userId = randomUUID()
      if (mode === 'changed-package') f.memory.set(s.pack.path, Buffer.from('edited'))
      if (mode === 'not-failed') f.failedNodes.clear()
      await expect(s.adapter.reconcile(s.c)).rejects.toThrow()
      expect(await f.store.operation(s.c, s.input.operationId)).toMatchObject({ runtimeScope: null, runtimeBinding: null, outputs: null })
      expect(s.start).not.toHaveBeenCalled()
      expect(s.cancel).not.toHaveBeenCalled()
    })

  it('rejects a settled coordinator without a dispatch and never initiates work while collecting', async () => {
    const s = await coordinatorOnly()
    for (let repeat = 0; repeat < 2; repeat++)
      await expect(s.adapter.collect(s.c)).rejects.toMatchObject({
        kind: 'pipeline_output_rejected', code: 'file_implementation_not_dispatched'
      })
    await expect(s.adapter.reconcile(s.c)).rejects.toMatchObject({ code: 'file_dispatch_unconfirmed' })
    expect(s.inspect).not.toHaveBeenCalled()
    expect(s.start).not.toHaveBeenCalled()
  })

  it('keeps ambiguous, concurrent or incomplete observations ineligible for retry', async () => {
    const s = await coordinatorOnly()
    const parent = s.parent
    const child = { id: randomUUID(), conversationId: parent.conversationId, dispatchState: 'pending' }
    for (const observations of [
      { executions: [] }, { executions: [parent, child] }, { executions: [parent, { ...child, conversationId: null }] },
      { executions: [parent, { ...parent, id: randomUUID() }] }, { executions: [{ ...parent, status: 'running' }] },
      { executions: [{ ...parent, completedAt: null }] }, { executions: [{ ...parent, xpertId: randomUUID() }] },
      { executions: [{ ...parent, conversationId: randomUUID() }] }, { executions: [{ ...parent, createdById: randomUUID() }] },
      { executions: [{ ...parent, invocationId: randomUUID() }] }, { executions: [{ ...parent, delegations: [{}] }] },
      { projectId: randomUUID() }, { diagnostics: [{ providerKey: 'missing' }] }
    ]) {
      f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => ({ ...s.graph, ...observations }) })
      await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ code: 'file_dispatch_unconfirmed' })
    }
    expect(s.start).not.toHaveBeenCalled()
  })

  it('retains a denied selection only as a diagnostic, and clears it on successful resolution', async () => {
    const s = await coordinatorOnly()
    const row = await f.store.operation(s.c, s.c.work.operationId)
    const source = 'loopfactory-codex-files'
    const target = s.invocation.request.target
    const catalog = f.capabilities.require(codingIntegrations)
    f.capabilities.register(codingIntegrations.id, { ...catalog,
      sources: async () => [{ descriptor: { id: source, runtime: target } }] })
    const selected = () => f.store.operation(s.c, row.id).then(r => ({
      ...r, context: { ...r.context, parameters: { ...r.context.parameters, codingSource: source } }
    }))
    const denied = { listManaged: async () => [], resolveManaged: async () => target }
    const snapshot = await selected()
    await expect(resolveSource(f.store, f.actor, snapshot, denied)).rejects.toMatchObject({ code: 'file_runtime_not_authorized' })
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({
      kind: 'pipeline_output_rejected', code: 'file_runtime_not_authorized'
    })
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => ({
      ...s.graph, executions: [s.parent, { ...s.executions[0], conversationId: s.parent.conversationId }]
    }) })
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ code: 'file_dispatch_unconfirmed' })
    await resolveSource(f.store, f.actor, await selected(), { ...denied, listManaged: async () => [{
      provider: target.provider, reference: target.reference, title: 'Test', toolName: 'codex', description: 'Test'
    }] })
    expect((await selected()).runtimeBinding).toBeNull()
    await s.register()
    await expect(resolveSource(f.store, f.actor, snapshot, denied)).rejects.toMatchObject({ code: 'file_runtime_not_authorized' })
    await expect(s.register()).resolves.toMatchObject({ registered: true })
  })

  it('keeps a missing registration uncertain, and reuses the pin when the registration reply is lost', async () => {
    const s = await attempt()
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ code: 'file_dispatch_unconfirmed' })
    expect(s.inspect).not.toHaveBeenCalled()
    const registered = await s.register()
    const restarted = new FileImplementation(f.store)
    expect(await restarted.registered(f.scope, s.scope)).toBe(true)
    expect(await restarted.register(f.scope, s.scope, s.input, undefined)).toEqual(registered)
    expect(s.inspect).toHaveBeenCalledTimes(1)
    expect(await new FileImplementationOperation(f.stages, restarted).collect(s.c)).toHaveProperty('candidate')
    expect(s.start).not.toHaveBeenCalled()
  })

  it.each(['running', 'unknown', 'unsettled', 'wrong-run', 'wrong-outcome', 'cancelled', 'missing-result'])(
    'does not make %s eligible for replay', async state => {
      const s = await attempt()
      await s.register()
      const saved = structuredClone(s.invocation)
      const proof = s.invocation.controlEvidence
      if (proof?.source !== 'provider' || proof.state !== 'settled') throw Error('Missing provider proof')
      if (state === 'running' || state === 'unknown') s.invocation.status = state
      if (state === 'unsettled') { s.invocation.status = 'failed'; delete s.invocation.controlEvidence }
      if (state === 'wrong-run') { s.invocation.status = proof.outcome = 'failed'; proof.runId = randomUUID() }
      if (state === 'wrong-outcome') s.invocation.status = 'failed'
      if (state === 'cancelled') s.invocation.status = proof.outcome = 'cancelled'
      if (state === 'missing-result') delete s.invocation.result
      await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ name: 'FileDeliveryError' })
      expect(await f.store.collect(s.c)).toBeNull()
      s.inspect.mockResolvedValueOnce(saved)
      expect(await s.adapter.collect(s.c)).toHaveProperty('candidate')
      expect(s.inspect.mock.calls).toEqual([[saved.id], [saved.id], [saved.id]])
      expect(s.start).not.toHaveBeenCalled()
    })

  it('recovers an interrupted seal on the same invocation without another dispatch or overwrite', async () => {
    const s = await attempt()
    await s.register()
    const write = jest.spyOn(f.store, 'seal').mockRejectedValueOnce(Error('storage_temporarily_unavailable'))
    await expect(s.adapter.collect(s.c)).rejects.toThrow('storage_temporarily_unavailable')
    expect(await f.store.collect(s.c)).toBeNull()
    const partial = new Map(f.memory)
    const restarted = new FileImplementationOperation(f.stages, new FileImplementation(f.store))
    const result = await restarted.collect(s.c)
    expect(await restarted.collect(s.c)).toEqual(result)
    expect(write).toHaveBeenCalledTimes(2)
    expect(f.memory.size).toBe(partial.size + 1)
    for (const [path, bytes] of partial) expect(f.memory.get(path)).toEqual(bytes)
    expect(s.inspect.mock.calls).toEqual(Array(4).fill([s.invocation.id]))
    expect(s.start).not.toHaveBeenCalled()
  })

  it('only permits passive recovery of an unsealed success on a failed current node via reconcile', async () => {
    const s = await attempt()
    await s.register()
    f.failedNodes.add(s.c.work.nodeInstanceId)
    await expect(s.adapter.collect(s.c)).rejects.toMatchObject({ code: 'file_operation_not_active' })
    const result = await s.adapter.reconcile(s.c)
    expect(result).toHaveProperty('candidate')
    expect(await s.adapter.reconcile(s.c)).toEqual(result)
    expect(s.start).not.toHaveBeenCalled()
  })

  it('refuses changed ownership and superseded recovery before sealing', async () => {
    const s = await attempt()
    await s.register()
    const different = { ...s.c, executor: { ...s.c.executor, conversationId: randomUUID() } }
    await expect(s.adapter.collect(different)).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(s.inspect).toHaveBeenCalledTimes(1)
    f.failedNodes.add(s.c.work.nodeInstanceId)
    f.supersede()
    await expect(s.adapter.reconcile(s.c)).rejects.toMatchObject({ code: 'file_operation_not_active' })
    expect(await f.store.collect(s.c)).toBeNull()
    expect(s.start).not.toHaveBeenCalled()
  })

  it('never follows a replacement dispatch on cancellation, even within the same round', async () => {
    const original = await setup(), other = await setup()
    await f.store.begin(original.c, 'implementation')
    const changed = { ...original.c, inputs: other.c.inputs }
    await expect(original.adapter.cancel(changed)).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(other.cancel).not.toHaveBeenCalled()
  })

  it('refuses a stored runtime scope from another conversation before issuing control', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    await f.store.operations.update(s.dispatch.work.operationId, { runtimeScope: { ...s.scope, conversationId: randomUUID() } })
    await expect(s.adapter.cancel(s.c)).rejects.toMatchObject({ code: 'file_runtime_scope_mismatch' })
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it.each(['subject', 'outcome', 'session', 'run', 'generation', 'status'])(
    'keeps a contradictory %s receipt uncertain and recovers on the original invocation', async change => {
      const s = await setup(), original = structuredClone(s.invocation)
      const proof = s.invocation.controlEvidence
      if (proof?.source !== 'provider') throw Error('Missing provider proof')
      if (change === 'subject') proof.subject.id = randomUUID()
      if (change === 'outcome') proof.outcome = 'cancelled'
      if (change === 'session') proof.sessionId = randomUUID()
      if (change === 'run') proof.runId = randomUUID()
      if (change === 'status') s.invocation.status = 'unknown'
      if (change === 'generation') {
        s.invocation.completionEvidence = 2
        s.invocation.executionTarget = { kind: 'provider', version: 1, generation: randomUUID() }
        proof.target = { ...s.invocation.executionTarget, generation: randomUUID() }
      }
      const before = new Map(f.memory)
      const result = await s.adapter.execute(s.c)
      expect(result).toMatchObject({ status: 'unknown', receiptKey: s.c.work.operationId })
      expect(result.control).toBeUndefined()
      expect(f.memory).toEqual(before)
      expect(await f.store.collect(s.c)).toBeNull()
      s.inspect.mockResolvedValueOnce(original)
      const recovered = new FileImplementationSubscription(new FileImplementation(f.store))
      expect(await recovered.inspect(s.c)).toMatchObject({ status: 'succeeded' })
      expect(s.inspect.mock.calls).toEqual([[original.id], [original.id]])
      expect(s.start).not.toHaveBeenCalled()
    })

  it('rejects a different invocation or scope even after a candidate has been sealed', async () => {
    const s = await setup()
    const saved = await s.adapter.execute(s.c)
    s.inspect.mockResolvedValueOnce({ ...s.invocation, id: randomUUID() })
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'unknown', code: 'file_invocation_mismatch' })
    s.inspect.mockResolvedValueOnce({ ...s.invocation, scope: { ...s.invocation.scope, projectId: randomUUID() } })
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'unknown', code: 'file_invocation_mismatch' })
    expect(await s.adapter.inspect(s.c)).toEqual(saved)
  })

  it('rechecks the pinned target on a duplicate callback', async () => {
    const s = await setup()
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'succeeded' })
    s.invocation.request.target.revision = 'other'
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'failed', code: 'file_runtime_binding_changed' })
  })

  it('waits for confirmed cancellation and never accepts another invocation’s stop receipt', async () => {
    const s = await setup()
    s.invocation.status = 'cancelling'
    delete s.invocation.controlEvidence
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelled'
    s.invocation.controlEvidence = { version: 1, source: 'host_admission', state: 'settled', scope: 'operation',
      outcome: 'cancelled', reason: 'not_started', subject: { kind: 'invocation', id: randomUUID() }, observedAt: new Date().toISOString() }
    delete s.invocation.handle
    expect(await s.adapter.cancel(s.c)).toMatchObject({ status: 'unknown' })
    s.invocation.controlEvidence.subject.id = s.invocation.id
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'cancelled', control: s.invocation.controlEvidence })
    expect(s.cancel).toHaveBeenCalledTimes(1)
    expect(s.start).not.toHaveBeenCalled()
    expect(await f.store.collect(s.c)).toBeNull()
  })

  it('converges simultaneous observations and a restarted subscriber on the same sealed candidate', async () => {
    const s = await setup()
    const receipts = await Promise.all([s.adapter.execute(s.c), s.adapter.inspect(s.c)])
    expect(receipts[0].status).toBe('succeeded')
    expect(receipts[1]).toEqual(receipts[0])
    const restart = new FileImplementationSubscription(new FileImplementation(f.store))
    const before = new Map(f.memory)
    expect(await restart.inspect(s.c)).toEqual(receipts[0])
    expect(f.memory).toEqual(before)
    expect(s.start).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it('observes an outstanding cancellation after the requirement changed, including after restart', async () => {
    const s = await setup()
    s.invocation.status = 'running'
    delete s.invocation.controlEvidence
    const id = s.c.work.operationId
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelling'
    expect(await s.adapter.cancel(s.c, id)).toMatchObject({ status: 'pending' })
    await f.store.cases.update(f.row.id, { revision: 2 })
    const resumed = new FileImplementationSubscription(new FileImplementation(f.store))
    expect(await resumed.inspect(s.c, id)).toMatchObject({ status: 'pending' })
    s.invocation.status = 'cancelled'
    s.invocation.controlEvidence = { version: 1, source: 'provider', state: 'settled', scope: 'operation',
      outcome: 'cancelled', sessionId: s.invocation.id, runId: s.invocation.id, receiptKey: s.invocation.id,
      subject: { kind: 'invocation', id: s.invocation.id }, observedAt: new Date().toISOString() }
    expect(await resumed.inspect(s.c, id)).toMatchObject({ status: 'cancelled', control: s.invocation.controlEvidence })
    expect(s.cancel).toHaveBeenCalledTimes(1)
    expect(s.inspect).toHaveBeenCalledTimes(3)
    expect(s.start).not.toHaveBeenCalled()
    expect((await f.store.operation(s.c, id)).outputs).toBeNull()
  })

  it('checks the operation receipt key before contacting the runtime', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    await expect(s.adapter.cancel(s.c, randomUUID())).rejects.toMatchObject({ code: 'file_operation_identity_conflict' })
    expect(await s.adapter.inspect(s.c, randomUUID())).toMatchObject({ status: 'failed', code: 'file_operation_identity_conflict' })
    expect(s.inspect).not.toHaveBeenCalled()
    expect(s.cancel).not.toHaveBeenCalled()
  })

  it('does not write candidate files after a late success in a superseded round', async () => {
    const s = await setup(), before = new Map(f.memory)
    await f.store.begin(s.c, 'implementation')
    f.supersede()
    expect(await s.adapter.inspect(s.c, s.c.work.operationId)).toMatchObject({ status: 'failed', code: 'file_operation_not_active' })
    expect(f.memory).toEqual(before)
  })

  it('accepts a settled v2 provider proof only with its original target generation', async () => {
    const s = await setup()
    const proof = s.invocation.controlEvidence
    if (proof?.source !== 'provider') throw Error('Missing provider proof')
    s.invocation.completionEvidence = 2
    s.invocation.executionTarget = { version: 1, kind: 'provider', generation: randomUUID() }
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'unknown', code: 'file_control_mismatch' })
    proof.target = structuredClone(s.invocation.executionTarget)
    expect(await s.adapter.inspect(s.c)).toMatchObject({ status: 'succeeded', control: proof })
  })

  it('keeps a settled success without a result open until the same invocation supplies it', async () => {
    const s = await setup()
    s.inspect.mockResolvedValueOnce({ ...s.invocation, result: undefined })
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'unknown', code: 'file_implementation_result_missing' })
    expect(await f.store.collect(s.c)).toBeNull()
    expect(await s.adapter.inspect(s.c, s.c.work.operationId)).toMatchObject({ status: 'succeeded' })
    expect(s.start).not.toHaveBeenCalled()
  })

  it('does not cancel or inspect after membership is revoked', async () => {
    const s = await setup()
    await f.store.begin(s.c, 'implementation')
    f.revoke()
    await expect(s.adapter.cancel(s.c, s.c.work.operationId)).rejects.toThrow('project_denied')
    await expect(s.adapter.inspect(s.c, s.c.work.operationId)).rejects.toThrow('project_denied')
    expect(s.cancel).not.toHaveBeenCalled()
    expect(s.inspect).not.toHaveBeenCalled()
  })

  it('preserves large source and diff fields through sealing, review input and passive recovery', async () => {
    const head = '/*' + 'x'.repeat(150_000) + '*/\n'
    const s = await setup(false, head)
    const receipt = await s.adapter.execute(s.c)
    if (receipt.status !== 'succeeded') throw Error('Expected a sealed candidate')
    const c = f.context({ candidate: { kind: 'evidence', value: receipt.outputs.candidate } })
    const candidate = await f.stages.candidate(c)
    if (!candidate.bundle) throw Error('Missing bundle')
    await expect(f.files.json(c, candidate.bundle)).rejects.toThrow()
    const stage = new FileReviewInput(f.stages, f.store)
    const snapshot = await stage.execute(c)
    if (snapshot.status !== 'succeeded') throw Error('Expected review evidence')
    const bundle = await f.store.read(c, snapshot.outputs.snapshot)
    expect(bundle).toMatchObject({ sources: [{ head }], files: [{ patch: '@@ -0,0 +1 @@\n+' + head }] })
    expect(await f.store.collect(c)).toEqual(snapshot.outputs)
    expect(await stage.inspect(c)).toEqual(snapshot)
    expect(await s.adapter.inspect(s.c)).toEqual(receipt)
    expect(s.start).not.toHaveBeenCalled()
  })
  it('rejects an oversized review text field without leaving a pending subscription', async () => {
    const s = await setup(false, 'x'.repeat(500_001))
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_review_bundle_invalid' })
  })
  it('seals only the manifest named and hashed by the successful CLI receipt', async () => {
    const s = await setup(), result = await s.adapter.execute(s.c)
    expect(result.status).toBe('succeeded')
    // A subscription cannot claim the host's separately reserved native Runtime intent.
    expect(result.execution).toBeUndefined()
    expect(result.control).toEqual(s.invocation.controlEvidence)
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    expect(value.invocationId).toBe(s.invocation.id)
    expect(value.files.map(file => file.sha256)).toEqual([s.source.sha256, s.pack.sha256])
    expect(await s.adapter.inspect(s.c)).toEqual(result)
  })
  it('does not report success again after the sealed candidate package was changed', async () => {
    const s = await setup(), result = await s.adapter.execute(s.c)
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    const pack = value.files.find(item => item.kind === 'package')!
    f.memory.set(pack.path, Buffer.alloc(pack.bytes))
    await expect(s.adapter.inspect(s.c)).resolves.toMatchObject({ status: 'failed', code: 'sealed_file_changed' })
  })
  it('rejects an unpinned runtime instead of interpreting a legacy result directly', async () => {
    const s = await setup()
    await f.store.operations.update(s.dispatch.work.operationId, { runtimeBinding: null })
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_handoff_invalid' })
  })
  it('refuses a changed candidate manifest even if an unrelated working copy exists', async () => {
    const s = await setup()
    f.memory.set(s.candidate.path, Buffer.from(JSON.stringify({ ...s.manifest, summary: 'Changed after CLI completion' })))
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_too_large' })
  })
  it('refuses candidate bytes that no longer match the CLI-pinned manifest', async () => {
    const s = await setup(); f.memory.set(s.source.path, Buffer.from('module.exports = 2\n'))
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'sealed_file_changed' })
  })
  it('never interprets successful status without process settlement as a completed candidate', async () => {
    const s = await setup(); delete s.invocation.controlEvidence
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'pending' })
    expect(await f.store.collect(s.c)).toBeNull()
  })
  it('accepts an unknown runtime through its pinned adapter while verifying the original candidate bytes', async () => {
    const s = await setup(true), result = await s.adapter.execute(s.c)
    expect(result.status).toBe('succeeded')
    if (result.status !== 'succeeded') throw Error('Expected completed candidate')
    const value = candidateSchema.parse(await f.store.read(s.c, result.outputs.candidate))
    expect(value.files.map(file => file.sha256)).toEqual([s.source.sha256, s.pack.sha256])
  })
  it('does not reinterpret missing extensions or changed runtime bindings as a new execution', async () => {
    const s = await setup(true)
    s.invocation.request.target.revision = 'other'
    expect(await s.adapter.execute(s.c)).toMatchObject({ status: 'failed', code: 'file_runtime_binding_changed' })
    s.invocation.request.target.revision = 'r2'
    f.capabilities.register(codingIntegrations, { projectSource: () => undefined, sources: async () => [], pin: () => { throw Error('must_not_repin') },
      readHandoff: () => { throw Error('coding_extension_unavailable') } })
    await expect(s.adapter.inspect(s.c)).rejects.toThrow('coding_extension_unavailable')
    expect(await f.store.collect(s.c)).toBeNull()
  })
  it('pins an arbitrary execution/source before sealing a new dispatch and never repins an existing receipt', async () => {
    const c = f.context(), row = await f.store.begin(c, 'dispatch')
    const invocationId = randomUUID(), taskId = randomUUID(), executionId = randomUUID()
    const caller = { ...f.actor, projectId: f.projectId, xpertId: c.executor.xpertId, workspaceId: c.executor.workspaceId,
      executionId: c.executor.executionId, conversationId: c.executor.conversationId, agentKey: 'developer' }
    const target = { bindingId: randomUUID(), provider: 'another-runtime', revision: '1', reference: 'another-profile', configuration: {} }
    const pin = jest.fn(() => ({ id: 'new-contribution', contractVersion: 1 as const,
      source: { kind: 'plugin' as const, scopeKey: 'system:global', pluginName: 'new-adapter', pluginVersion: '1.0.0' } }))
    f.capabilities.register(codingIntegrations, { projectSource: () => undefined, sources: async () => [], pin, readHandoff: () => { throw Error('unused') } })
    f.capabilities.register(ProjectTasksRuntimeCapability.id, { graph: async () => ({ executions: [{ id: executionId, taskId, invocationId }] }) })
    const inspect = jest.fn().mockResolvedValue({ id: invocationId,
      scope: { ...f.actor, projectId: f.projectId, workspaceId: caller.workspaceId, callerAgentKey: caller.agentKey,
        conversationId: c.executor.conversationId, callerXpertId: c.executor.xpertId }, request: { target } })
    const input = { operationId: row.id, taskId, executionId }
    const saved = await f.implementation.register(c, caller, input, { inspect })
    expect(inspect).toHaveBeenCalledWith(invocationId)
    expect(await f.implementation.register(c, caller, input, undefined)).toEqual(saved)
    await expect(f.implementation.register(c, { ...caller, workspaceId: randomUUID() }, input, { inspect }))
      .rejects.toMatchObject({ code: 'file_runtime_scope_mismatch' })
    expect(pin).toHaveBeenCalledTimes(1)
    const stored = await f.store.operation(c, row.id)
    expect(stored.runtimeBinding).toMatchObject({ version: 1, target: { provider: 'another-runtime' }, contribution: pin.mock.results[0].value })
  })
})
