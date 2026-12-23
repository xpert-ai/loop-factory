import { assertDelivery, readProjectExports, resolveSource, selectionDenied, sourceActor } from './project-exports'
import { recoverDispatch } from './recover-dispatch'
import { Injectable } from '@nestjs/common'
import { In, IsNull, Raw } from 'typeorm'
import {
  AgentRuntimeFactoryCapability, ProjectTasksRuntimeCapability, isAgentInvocationTerminal, agentOutputDeliverySchema,
  type AgentInvocationApi, type ProjectPipelineAssistantContext, type ProjectPipelineContext, type ProjectPipelineOperationContext, type RuntimeIdentityScope
} from '@xpert-ai/plugin-sdk'
import type { ProjectPipelineOperationReceipt } from '@xpert-ai/contracts'
import { FileDeliveryStore, operationRoot, where } from './store'
import { refs, contextSchema, runtimeScopeSchema, dispatchSchema, candidateManifestSchema, candidateSchema,
  FileDeliveryError, type Candidate, type FileRef } from './contracts'
import { digest, canonical } from '../constants'
import { bytesHash, MAX_TOTAL } from './files'
import { codingIntegrations, runtimeBindingSchema, evidenceSchema, matchesInvocation, matchesControl } from './runtime-handoff'

// Only expose failures produced by the fixed runtime protocol, never arbitrary CLI output.
function handoffFailure(error: string | undefined, reportPath?: string) {
  if (error === 'Coding CLI exited with code 0 but handoff file report.md is missing (ENOENT).' ||
    (reportPath && error === `Coding CLI exited with code 0 but handoff file ${reportPath} is missing (ENOENT).`))
    return 'file_handoff_report_missing'
  if (error === 'Coding CLI exited with code 0 but handoff file result.json is missing (ENOENT).')
    return 'file_handoff_result_missing'
  if (error === 'Coding CLI exited with code 0 but the declared handoff report is absent from result.json evidence.')
    return 'file_handoff_report_unlisted'
  if (error === 'The handoff report must be nonempty UTF-8 within 256 KiB.') return 'file_handoff_report_invalid'
  return 'file_implementation_failed'
}

type Operation = Awaited<ReturnType<FileDeliveryStore['operation']>>
type Dispatch = ReturnType<typeof dispatchSchema.parse>

@Injectable()
export class FileImplementation {
  constructor(private readonly store: FileDeliveryStore) {}

  /** A terminal child notification may start another turn in the same conversation.
   * Only the immutable, owned dispatch receipt can end this role without another model call. */
  async registered(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }) {
    if (!caller.conversationId || !caller.xpertId) return false
    await this.store.access(c)
    const rows = await this.store.operations.find({ where: { ...where(c), phase: In(['dispatch', 'implementation']),
      context: Raw(column => `(${column} -> 'executor' ->> 'conversationId') = :conversationId`,
        { conversationId: caller.conversationId }) }, take: 2 })
    if (!rows.length) return false
    if (rows.length !== 1) throw new FileDeliveryError('file_dispatch_identity_ambiguous')
    const row = await this.store.operation(c, rows[0].id), executor = row.context.executor
    if (!executor || executor.xpertId !== caller.xpertId ||
      (executor.userId ?? row.context.actor.userId) !== c.actor.userId)
      throw new FileDeliveryError('file_producer_mismatch')
    return Boolean(await this.registration(c, row))
  }

  private async registration(c: ProjectPipelineContext, row: Operation): Promise<Dispatch | null> {
    let receipt: Dispatch | undefined
    if (row.phase === 'dispatch') {
      if (!row.outputs) return null
      receipt = dispatchSchema.parse(await this.store.read(c, this.store.references(row.id, row.outputs).dispatch))
    } else {
      if ((!row.runtimeScope && !row.runtimeBinding && !row.outputs) || selectionDenied(row)) return null
      this.checkScope(c, row.context, runtimeScopeSchema.parse(row.runtimeScope))
      receipt = runtimeBindingSchema.parse(row.runtimeBinding).dispatch
    }
    if (!receipt || receipt.operationId !== row.id) throw new FileDeliveryError('file_operation_identity_conflict')
    return receipt
  }

  async register(c: ProjectPipelineContext, caller: RuntimeIdentityScope,
    input: { operationId: string; taskId: string; executionId: string }, invocations: Pick<AgentInvocationApi, 'inspect' | 'listManaged' | 'resolveManaged'> | undefined) {
    const row = await this.store.operation(c, input.operationId), executor = row.context.executor
    if (!['dispatch', 'implementation'].includes(row.phase) || !executor ||
      executor.conversationId !== caller.conversationId || executor.xpertId !== caller.xpertId ||
      (executor.userId ?? row.context.actor.userId) !== c.actor.userId) throw new FileDeliveryError('file_producer_mismatch')
    const scope = runtimeScopeSchema.parse(caller)
    this.checkScope(c, row.context, scope)
    const existing = await this.registration(c, row)
    if (existing) {
      if (existing.taskId !== input.taskId || existing.executionId !== input.executionId) throw new FileDeliveryError('file_dispatch_already_registered')
      return { registered: true, ...existing }
    }
    await this.store.active(c, row)
    const graph = await this.store.capabilities.require(ProjectTasksRuntimeCapability).graph(c)
    const attempt = graph.executions.find(item => item.id === input.executionId && item.taskId === input.taskId)
    if (!attempt?.invocationId) throw new FileDeliveryError('file_task_execution_required')
    // The tool may only inspect through the host-bound execution. Background collection uses the stored binding.
    if (!invocations) throw new FileDeliveryError('file_invocation_api_unavailable',
      'The current execution has no scoped invocation API. Keep the existing task and report the configuration issue.')
    const invocation = await invocations.inspect(attempt.invocationId)
    if (!matchesInvocation(scope, attempt.invocationId, invocation)) throw new FileDeliveryError('file_runtime_scope_mismatch')
    const { bindingId, provider, reference, revision } = invocation.request.target
    const registry = this.store.capabilities.require(codingIntegrations)
    const actor = sourceActor(c.actor)
    const contribution = registry.pin(actor, invocation.request.target)
    const selected = await resolveSource(this.store, c.actor, row, invocations)
    if (selected && (row.context.parameters.codingSource !== contribution.id ||
        canonical(selected) !== canonical({ bindingId, provider, reference, revision })))
      throw new FileDeliveryError('file_runtime_source_mismatch')
    if (registry.projectSource(actor, contribution)) {
      if (!selected) throw new FileDeliveryError('file_runtime_selection_required')
      assertDelivery(row, invocation)
    }
    const saved = dispatchSchema.parse({ schemaVersion: 1, operationId: row.id, taskId: input.taskId,
      executionId: input.executionId, invocationId: invocation.id, summary: 'Implementation delegated; candidate not yet accepted.' })
    // The new operation has just one final output (candidate). Pin the intermediate
    // registration with its trusted runtime in one write, outside model-writable files.
    const runtimeBinding = runtimeBindingSchema.parse({ version: 1, target: { bindingId, provider, reference, revision },
      ...(row.phase === 'implementation' ? { dispatch: saved } : {}),
      contribution })
    if (!row.runtimeScope) {
      await this.store.operations.update({ ...where(c), id: row.id, runtimeScope: IsNull(), runtimeBinding: IsNull(), outputs: IsNull() },
        { runtimeScope: scope, runtimeBinding })
    }
    const stored = await this.store.operation(c, row.id)
    const binding = runtimeBindingSchema.parse(stored.runtimeBinding)
    if (binding.dispatch && canonical(binding.dispatch) !== canonical(saved))
      throw new FileDeliveryError('file_dispatch_already_registered')
    if (canonical(runtimeScopeSchema.parse(stored.runtimeScope)) !== canonical(scope) ||
      canonical(binding) !== canonical(runtimeBinding)) throw new FileDeliveryError('file_runtime_scope_mismatch')
    if (row.phase === 'dispatch')
      await this.store.seal({ ...row.context, actor: c.actor }, { dispatch: { schemaRef: refs.dispatchSchema, value: saved } })
    return { registered: true, ...saved }
  }

  private checkScope(c: ProjectPipelineContext, producer: ReturnType<typeof contextSchema.parse>, scope: ReturnType<typeof runtimeScopeSchema.parse>) {
    const executor = producer.executor
    if (!executor || scope.projectId !== c.projectId || scope.tenantId !== c.actor.tenantId ||
      scope.organizationId !== c.actor.organizationId || scope.userId !== (executor.userId ?? producer.actor.userId) ||
      scope.workspaceId !== executor.workspaceId || scope.conversationId !== executor.conversationId || scope.xpertId !== executor.xpertId)
      throw new FileDeliveryError('file_runtime_scope_mismatch')
  }

  async collect(c: ProjectPipelineAssistantContext, mode: 'collect' | 'reconcile') {
    const row = await this.store.operation(c, c.work.operationId)
    // The bridge prepares as the owner and collects as the pinned executor.
    const actor = { ...row.context.actor, userId: row.context.executor?.userId ?? row.context.actor.userId }
    if (row.phase !== 'implementation' || row.caseId !== c.subjects[0]?.objectKey ||
      canonical({ ...row.context, actor }) !== canonical(contextSchema.parse(c)))
      throw new FileDeliveryError('file_operation_identity_conflict')
    const dispatch = await this.registration(c, row)
    if (!dispatch) {
      if (mode === 'reconcile') {
        const recovered = await recoverDispatch(this.store, c, row)
        if (recovered)
          return this.observeTask(c, row, { ...row, ...recovered.registration }, recovered.dispatch, false, mode, recovered)
      }
      if (mode === 'collect' && await this.confirmedNoDispatch(c, row))
        return { status: 'failed' as const, receiptKey: row.id,
          code: selectionDenied(row) ? 'file_runtime_not_authorized' : 'file_implementation_not_dispatched' }
      throw new FileDeliveryError('file_dispatch_unconfirmed')
    }
    return this.observeTask(c, row, row, dispatch, false, mode)
  }

  // Project Tasks commits an execution with its caller conversation and dispatch
  // intent before submitting to a runtime. Check the whole project, including
  // pending intents, only after the exact coordinator attempt has settled.
  private async confirmedNoDispatch(c: ProjectPipelineAssistantContext, row: Operation) {
    const { executor, work } = c
    if (executor.executionId !== row.id) return false
    const graph = await this.store.capabilities.require(ProjectTasksRuntimeCapability).graph(c)
    if (graph.projectId !== c.projectId || graph.diagnostics?.length !== 0) return false
    const parents = graph.executions.filter(item => item.sourceKey === row.id)
    if (parents.length !== 1) return false
    const [parent] = parents
    if (!parent.id || parent.agentExecutionId !== executor.executionId || parent.xpertId !== executor.xpertId ||
      parent.createdById !== c.actor.userId || parent.conversationId !== executor.conversationId ||
      parent.status !== 'succeeded' || !parent.completedAt || parent.delegations?.length ||
      parent.invocationId || parent.dispatchRequestId || parent.dispatchState) return false
    if (graph.executions.some(item => item.id !== parent.id &&
      (item.conversationId === executor.conversationId || item.agentExecutionId === executor.executionId ||
        (!item.conversationId && (item.invocationId || item.dispatchRequestId || item.dispatchState))))) return false
    const active = await this.store.active(c, row)
    const node = active.nodes.find(item => item.id === work.nodeInstanceId)
    if (!node?.taskIds?.includes(parent.taskId) || !node.executionIds?.includes(parent.id)) return false
    // A concurrent registration must win over a stale negative observation.
    const latest = await this.store.operation(c, row.id)
    return !latest.runtimeScope && !latest.outputs && (!latest.runtimeBinding || selectionDenied(latest))
  }

  async observe(c: ProjectPipelineOperationContext, cancel = false, receiptKey?: string): Promise<ProjectPipelineOperationReceipt> {
    const id = c.work.operationId
    if (receiptKey !== undefined && receiptKey !== id) throw new FileDeliveryError('file_operation_identity_conflict')
    // A pending cancellation remains observable after the subject changes.
    const row = cancel || receiptKey !== undefined
      ? await this.store.operation(c, id) : await this.store.begin(c, 'implementation')
    if (row.phase !== 'implementation' || row.caseId !== c.subjects[0]?.objectKey ||
      canonical(row.context) !== canonical(contextSchema.parse(c))) throw new FileDeliveryError('file_operation_identity_conflict')
    const dispatch = dispatchSchema.parse(await this.store.input(c, 'dispatch'))
    const producer = await this.store.operation(c, dispatch.operationId)
    return this.observeTask(c, row, producer, dispatch, cancel, 'collect')
  }

  private async observeTask(c: ProjectPipelineOperationContext, row: Operation, producer: Operation,
    dispatch: Dispatch, cancel: boolean, mode: 'collect' | 'reconcile',
    recovered?: NonNullable<Awaited<ReturnType<typeof recoverDispatch>>>): Promise<ProjectPipelineOperationReceipt> {
    const id = row.id
    const scope = runtimeScopeSchema.parse(producer.runtimeScope)
    this.checkScope(c, producer.context, scope)
    const pinned = runtimeBindingSchema.parse(producer.runtimeBinding)
    const observe = () => {
      const api = this.store.capabilities.require(AgentRuntimeFactoryCapability).createScopedApi(scope)
      return cancel ? api.cancel(dispatch.invocationId) : api.inspect(dispatch.invocationId)
    }
    const invocation = recovered?.invocation ?? await observe()
    if (!matchesInvocation(scope, dispatch.invocationId, invocation))
      return { status: 'unknown', receiptKey: id, code: 'file_invocation_mismatch' }
    if (!matchesControl(invocation))
      return { status: 'unknown', receiptKey: id, code: 'file_control_mismatch' }
    // The Project Task owns the Invocation. Observation never claims another native execution.
    const receipt = { receiptKey: id, control: invocation.controlEvidence }
    if (invocation.controlEvidence?.state !== 'settled' || !isAgentInvocationTerminal(invocation.status))
      return { ...receipt, status: invocation.status === 'unknown' ? 'unknown' : 'pending' }
    const { bindingId, provider, reference, revision } = invocation.request.target
    if (canonical(pinned.target) !== canonical({ bindingId, provider, reference, revision }))
      throw new FileDeliveryError('file_runtime_binding_changed')
    if (invocation.status === 'cancelled') return { ...receipt, status: 'cancelled' }
    const delivery = agentOutputDeliverySchema.safeParse(invocation.request.input.delivery)
    const declared = delivery.success ? delivery.data.reportPath : undefined
    if (invocation.status === 'failed' && !row.outputs)
      return { ...receipt, status: 'failed', code: handoffFailure(invocation.error, declared) }
    if (invocation.status !== 'succeeded') return { ...receipt, status: 'unknown', code: 'file_control_mismatch' }
    if (cancel) return { ...receipt, status: 'cancelled' }
    const existing = await this.store.collect(c)
    if (existing && !recovered) return { ...receipt, status: 'succeeded', outputs: existing }
    if (!invocation.result) return { status: 'unknown', receiptKey: id, code: 'file_implementation_result_missing' }
    await this.store.active(c, row, mode)
    const catalog = this.store.capabilities.require(codingIntegrations)
    const actor = sourceActor(c.actor)
    const source = catalog.projectSource(actor, pinned.contribution)
    const verified = source ? await readProjectExports(this.store, c, producer, invocation, source) : undefined
    const handoff = evidenceSchema.parse(catalog.readHandoff(actor, pinned.contribution, invocation, verified))
    if (recovered && handoff.decision !== 'completed') throw new FileDeliveryError('file_implementation_unconfirmed')
    const { directory } = handoff
    if (handoff.invocationId !== invocation.id)
      throw new FileDeliveryError('file_handoff_identity_mismatch')
    const collected = invocation.result.report
    const report = handoff.artifacts.find(file => file.path === 'report.md') ??
      handoff.artifacts.find(file => declared && !['result.json', 'task.md', 'candidate.json'].includes(declared) &&
        file.path === declared && collected?.status === 'completed' && collected.path === declared &&
        collected.sha256 === file.sha256 && file.bytes > 0 && file.bytes <= 256 * 1024)
    if (!report) throw new FileDeliveryError('file_implementation_report_missing')
    const sealedReport = await this.store.files.copy(c, { ...report, path: `${directory}/${report.path}` },
      `${operationRoot(row.caseId, row.id)}/candidate/report.md`)
    let files: Candidate['files'] = [], bundle: FileRef | null = null
    if (handoff.decision === 'completed') {
      const workingRoot = `${operationRoot(producer.caseId, producer.id)}/work`
      const manifestReceipt = handoff.artifacts.find(file => file.path === 'candidate.json')
      if (!manifestReceipt || manifestReceipt.bytes > 256 * 1024) throw new FileDeliveryError('file_candidate_receipt_missing')
      const raw = await this.store.files.verified(c, { ...manifestReceipt, path: `${directory}/candidate.json` })
      // Only these exact bytes are bound to the settled CLI receipt. A read or digest
      // error above still has an uncertain outcome and must never authorize a retry.
      let value: unknown
      try { value = JSON.parse(raw.toString('utf8')) }
      catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        return { ...receipt, status: 'failed', code: 'file_candidate_json_invalid' }
      }
      const parsedManifest = candidateManifestSchema.safeParse(value)
      if (!parsedManifest.success) {
        const identity = parsedManifest.error.issues.some(issue => issue.path[0] === 'operationId')
        return { ...receipt, status: 'failed', code: identity ? 'file_candidate_operation_invalid' : 'file_candidate_invalid' }
      }
      const manifest = parsedManifest.data
      if (manifest.operationId !== producer.id || new Set(manifest.files.map(file => file.path)).size !== manifest.files.length ||
        !manifest.files.some(file => file.kind === 'package') || manifest.files.reduce((n, file) => n + file.bytes, 0) > MAX_TOTAL)
        return { ...receipt, status: 'failed', code: 'file_candidate_invalid' }
      const review = await this.store.files.checkReviewBundle(c, {
        ...manifest.reviewBundle, path: `${workingRoot}/${manifest.reviewBundle.path}`
      })
      if (!review.ok) return { ...receipt, status: 'failed', code: review.code }
      const parsed = review.data
      for (const file of manifest.files) {
        const content = await this.store.files.verified(c, { ...file, path: `${workingRoot}/${file.path}` })
        if (file.kind !== 'package') {
          const source = parsed.sources.find(item => item.path === file.path)
          if (!source || source.head === null || bytesHash(Buffer.from(source.head)) !== file.sha256)
            throw new FileDeliveryError('file_review_candidate_mismatch', `Review source does not match candidate: ${file.path}`)
        }
        const destination = `${operationRoot(row.caseId, row.id)}/candidate/files/${file.path}`
        const copied = await this.store.files.put(c, destination, content)
        files.push({ ...copied, kind: file.kind })
      }
      const sourceNames = new Set(manifest.files.filter(file => file.kind !== 'package').map(file => file.path))
      if (parsed.sources.some(source => source.head !== null && !sourceNames.has(source.path)))
        throw new FileDeliveryError('file_review_candidate_mismatch')
      bundle = await this.store.files.putJson(c, `${operationRoot(row.caseId, row.id)}/candidate/review-bundle.json`, parsed)
    }
    const candidate = candidateSchema.parse({ schemaVersion: 1, operationId: row.id, invocationId: invocation.id,
      decision: handoff.decision, summary: handoff.summary, report: sealedReport, files, bundle,
      candidateDigest: digest({ files, bundle }) })
    return { ...receipt, status: 'succeeded', outputs: await this.store.seal(c, {
      candidate: { schemaRef: refs.candidateSchema, value: candidate }
    }, mode, recovered?.registration) }
  }
}
