import { Injectable } from '@nestjs/common'
import { IsNull, Raw } from 'typeorm'
import {
  AgentRuntimeFactoryCapability, ProjectTasksRuntimeCapability,
  type ProjectPipelineContext, type ProjectPipelineOperationContext, type RuntimeIdentityScope
} from '@xpert-ai/plugin-sdk'
import { projectPipelineJsonSchema, type ProjectPipelineOperationReceipt } from '@xpert-ai/contracts'
import { FileDeliveryStore, operationRoot, where } from './store'
import { refs, runtimeScopeSchema, dispatchSchema, candidateManifestSchema, candidateSchema, bundleSourcesSchema,
  FileDeliveryError, type Candidate, type FileRef } from './contracts'
import { digest, canonical } from '../constants'
import { bytesHash, MAX_TOTAL } from './files'
import { codingIntegrations, runtimeBindingSchema, evidenceSchema } from './runtime-handoff'

@Injectable()
export class FileImplementation {
  constructor(private readonly store: FileDeliveryStore) {}

  /** A terminal child notification may start another turn in the same conversation.
   * Only the immutable, owned dispatch receipt can end this role without another model call. */
  async registered(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }) {
    if (!caller.conversationId || !caller.xpertId) return false
    await this.store.access(c)
    const rows = await this.store.operations.find({ where: { ...where(c), phase: 'dispatch',
      context: Raw(column => `(${column} -> 'executor' ->> 'conversationId') = :conversationId`,
        { conversationId: caller.conversationId }) }, take: 2 })
    if (!rows.length) return false
    if (rows.length !== 1) throw new FileDeliveryError('file_dispatch_identity_ambiguous')
    const row = await this.store.operation(c, rows[0].id), executor = row.context.executor
    if (!executor || executor.xpertId !== caller.xpertId ||
      (executor.userId ?? row.context.actor.userId) !== c.actor.userId)
      throw new FileDeliveryError('file_producer_mismatch')
    if (!row.outputs) return false
    const receipt = dispatchSchema.parse(await this.store.read(c, this.store.references(row.id, row.outputs).dispatch))
    if (receipt.operationId !== row.id) throw new FileDeliveryError('file_operation_identity_conflict')
    return true
  }

  async register(c: ProjectPipelineContext, caller: RuntimeIdentityScope,
    input: { operationId: string; taskId: string; executionId: string }) {
    const row = await this.store.operation(c, input.operationId), executor = row.context.executor
    if (row.phase !== 'dispatch' || !executor || executor.conversationId !== caller.conversationId || executor.xpertId !== caller.xpertId ||
      (executor.userId ?? row.context.actor.userId) !== c.actor.userId) throw new FileDeliveryError('file_producer_mismatch')
    if (row.outputs) {
      const saved = dispatchSchema.parse(await this.store.read(c, this.store.references(row.id, row.outputs).dispatch))
      if (saved.taskId !== input.taskId || saved.executionId !== input.executionId) throw new FileDeliveryError('file_dispatch_already_registered')
      return { registered: true, ...saved }
    }
    await this.store.active(c, row)
    const scope = runtimeScopeSchema.parse(caller)
    const graph = await this.store.capabilities.require(ProjectTasksRuntimeCapability).graph(c)
    const attempt = graph.executions.find(item => item.id === input.executionId && item.taskId === input.taskId)
    if (!attempt?.invocationId) throw new FileDeliveryError('file_task_execution_required')
    const invocation = await this.store.capabilities.require(AgentRuntimeFactoryCapability).createScopedApi(scope).inspect(attempt.invocationId)
    if (invocation.scope.projectId !== c.projectId || invocation.scope.conversationId !== executor.conversationId ||
      invocation.scope.callerXpertId !== executor.xpertId || invocation.scope.tenantId !== c.actor.tenantId ||
      invocation.scope.organizationId !== c.actor.organizationId || invocation.scope.userId !== c.actor.userId)
      throw new FileDeliveryError('file_runtime_scope_mismatch')
    const { bindingId, provider, reference, revision } = invocation.request.target
    const runtimeBinding = runtimeBindingSchema.parse({ version: 1, target: { bindingId, provider, reference, revision },
      contribution: this.store.capabilities.require(codingIntegrations).pin({ ...c.actor, organizationId: c.actor.organizationId ?? null }, invocation.request.target) })
    const saved = dispatchSchema.parse({ schemaVersion: 1, operationId: row.id, taskId: input.taskId,
      executionId: input.executionId, invocationId: invocation.id, summary: 'Implementation delegated; candidate not yet accepted.' })
    // Persist the trusted caller separately from model-written files before sealing the dispatch receipt.
    if (row.runtimeScope && (canonical(runtimeScopeSchema.parse(row.runtimeScope)) !== canonical(scope) ||
      canonical(runtimeBindingSchema.parse(row.runtimeBinding)) !== canonical(runtimeBinding)))
      throw new FileDeliveryError('file_runtime_scope_mismatch')
    if (!row.runtimeScope) {
      await this.store.operations.update({ ...where(c), id: row.id, runtimeScope: IsNull() }, { runtimeScope: scope, runtimeBinding })
      const stored = await this.store.operation(c, row.id)
      if (canonical(runtimeScopeSchema.parse(stored.runtimeScope)) !== canonical(scope) ||
        canonical(runtimeBindingSchema.parse(stored.runtimeBinding)) !== canonical(runtimeBinding))
        throw new FileDeliveryError('file_runtime_scope_mismatch')
    }
    await this.store.seal({ ...row.context, actor: c.actor }, { dispatch: { schemaRef: refs.dispatchSchema, value: saved } })
    return { registered: true, ...saved }
  }

  private async delegated(c: ProjectPipelineOperationContext) {
    const dispatch = dispatchSchema.parse(await this.store.input(c, 'dispatch'))
    const producer = await this.store.operation(c, dispatch.operationId)
    if (producer.context.work.roundId !== c.work.roundId || producer.context.work.inputDigest !== c.work.inputDigest ||
      producer.context.work.generation !== c.work.generation) throw new FileDeliveryError('file_dispatch_superseded')
    const scope = runtimeScopeSchema.parse(producer.runtimeScope)
    return { dispatch, producer, api: this.store.capabilities.require(AgentRuntimeFactoryCapability).createScopedApi(scope) }
  }

  async observe(c: ProjectPipelineOperationContext, cancel = false): Promise<ProjectPipelineOperationReceipt> {
    const row = cancel ? await this.store.operation(c, c.work.operationId) : await this.store.begin(c, 'implementation')
    if (row.phase !== 'implementation' || canonical(row.context.work) !== canonical(c.work))
      throw new FileDeliveryError('file_operation_identity_conflict')
    const { dispatch, producer, api } = await this.delegated(c)
    const invocation = await (cancel ? api.cancel(dispatch.invocationId) : api.inspect(dispatch.invocationId))
    // This subscription observes a Project Task's existing Invocation. It does not
    // own a native runtime_binding intent or another TaskExecution for that Invocation.
    // Preserve control evidence here; dispatch/candidate files retain its exact identity.
    const receipt = { receiptKey: c.work.operationId, control: invocation.controlEvidence }
    if (invocation.controlEvidence?.state !== 'settled')
      return { ...receipt, status: invocation.status === 'unknown' ? 'unknown' : 'pending' }
    if (invocation.status === 'cancelled') return { ...receipt, status: 'cancelled' }
    if (invocation.status !== 'succeeded') return { ...receipt, status: 'failed', code: 'file_implementation_failed' }
    if (cancel) return { ...receipt, status: 'cancelled' }
    const existing = await this.store.collect(c)
    if (existing) return { ...receipt, status: 'succeeded', outputs: existing }
    const pinned = runtimeBindingSchema.parse(producer.runtimeBinding)
    const { bindingId, provider, reference, revision } = invocation.request.target
    if (canonical(pinned.target) !== canonical({ bindingId, provider, reference, revision }))
      throw new FileDeliveryError('file_runtime_binding_changed')
    const handoff = evidenceSchema.parse(this.store.capabilities.require(codingIntegrations)
      .readHandoff({ ...c.actor, organizationId: c.actor.organizationId ?? null }, pinned.contribution, invocation))
    const { directory } = handoff
    if (handoff.invocationId !== invocation.id)
      throw new FileDeliveryError('file_handoff_identity_mismatch')
    const report = handoff.artifacts.find(file => file.path === 'report.md')
    if (!report) throw new FileDeliveryError('file_implementation_report_missing')
    const sealedReport = await this.store.files.copy(c, { ...report, path: `${directory}/report.md` },
      `${operationRoot(row.caseId, row.id)}/candidate/report.md`)
    let files: Candidate['files'] = [], bundle: FileRef | null = null
    if (handoff.decision === 'completed') {
      const workingRoot = `${operationRoot(producer.caseId, producer.id)}/work`
      const manifestReceipt = handoff.artifacts.find(file => file.path === 'candidate.json')
      if (!manifestReceipt || manifestReceipt.bytes > 256 * 1024) throw new FileDeliveryError('file_candidate_receipt_missing')
      const raw = await this.store.files.verified(c, { ...manifestReceipt, path: `${directory}/candidate.json` })
      const manifest = candidateManifestSchema.parse(JSON.parse(raw.toString('utf8')))
      if (manifest.operationId !== producer.id || new Set(manifest.files.map(file => file.path)).size !== manifest.files.length ||
        !manifest.files.some(file => file.kind === 'package') || manifest.files.reduce((n, file) => n + file.bytes, 0) > MAX_TOTAL)
        throw new FileDeliveryError('file_candidate_invalid')
      if (manifest.reviewBundle.bytes > 5_000_000) throw new FileDeliveryError('file_review_bundle_too_large')
      const review = await this.store.files.verified(c, { ...manifest.reviewBundle, path: `${workingRoot}/${manifest.reviewBundle.path}` })
      const reviewJson = projectPipelineJsonSchema.parse(JSON.parse(review.toString('utf8')))
      const parsed = bundleSourcesSchema.parse(reviewJson)
      if (new Set(parsed.sources.map(file => file.path)).size !== parsed.sources.length)
        throw new FileDeliveryError('file_review_sources_invalid')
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
      if (parsed.sources.some(source => source.head !== null && !sourceNames.has(source.path)) ||
        parsed.files.some(file => !parsed.sources.some(source => source.path === file.filename)))
        throw new FileDeliveryError('file_review_candidate_mismatch')
      bundle = await this.store.files.putJson(c, `${operationRoot(row.caseId, row.id)}/candidate/review-bundle.json`, reviewJson)
    }
    const candidate = candidateSchema.parse({ schemaVersion: 1, operationId: row.id, invocationId: invocation.id,
      decision: handoff.decision, summary: handoff.summary, report: sealedReport, files, bundle,
      candidateDigest: digest({ files, bundle }) })
    return { ...receipt, status: 'succeeded', outputs: await this.store.seal(c, {
      candidate: { schemaRef: refs.candidateSchema, value: candidate }
    }) }
  }
}
