import { isDeepStrictEqual } from 'node:util'
import { Inject, Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, Repository } from 'typeorm'
import { z } from 'zod/v3'
import {
  ProjectAccessRuntimeCapability, ProjectPipelinesRuntimeCapability, ProjectPipelineCatalogRuntimeCapability,
  ProjectPipelineCommandsRuntimeCapability, ProjectPipelineEvidenceRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityRegistry,
  type ProjectPipelineAssistantContext, type ProjectPipelineContext, type ProjectPipelineOperationContext
} from '@xpert-ai/plugin-sdk'
import type { ProjectPipelineGraph, ProjectPipelineEvidenceRef, ProjectPipelineJsonValue, ProjectPipelineSubjectVersion } from '@xpert-ai/contracts'
import { FileDeliveryCase, FileDeliveryOperation } from './entities'
import type { recoverDispatch } from './recover-dispatch'
import { bytesHash, FileDeliveryFiles } from './files'
import { PLUGIN_TEMPLATE } from '../plugin-development/pipeline'
import { refs, TEMPLATE, PREVIOUS_TEMPLATE, contextSchema, outputsSchema, fileRefSchema, storedDelivery, FileDeliveryError } from './contracts'
import { canonical, digest, identity, TYPE } from '../constants'
import { readForStart, RevisionUnconfirmed } from './start-errors'

const producers = {
  dispatch: { phase: 'dispatch', schema: refs.dispatchSchema },
  candidate: { phase: 'implementation', schema: refs.candidateSchema },
  verification: { phase: 'verify', schema: refs.verificationSchema }
} as const

export const where = (c: ProjectPipelineContext) => ({ tenantId: c.actor.tenantId,
  organizationId: c.actor.organizationId ?? IsNull(), projectId: c.projectId })
export const audit = (c: ProjectPipelineContext) => ({ tenantId: z.string().uuid().parse(c.actor.tenantId),
  organizationId: c.actor.organizationId ?? null, projectId: c.projectId })
export const caseRoot = (caseId: string) => `.loopfactory/cases/${caseId}`
export const operationRoot = (caseId: string, operationId: string) => `${caseRoot(caseId)}/operations/${operationId}`

@Injectable()
export class FileDeliveryStore {
  constructor(@InjectRepository(FileDeliveryCase) readonly cases: Repository<FileDeliveryCase>,
    @InjectRepository(FileDeliveryOperation) readonly operations: Repository<FileDeliveryOperation>,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) readonly capabilities: RuntimeCapabilityRegistry,
    readonly files: FileDeliveryFiles) {}
  async access(c: ProjectPipelineContext) {
    return this.capabilities.require(ProjectAccessRuntimeCapability).assertEdit(c)
  }
  async get(c: ProjectPipelineContext, id: string) {
    await this.access(c)
    const row = await this.cases.findOneBy({ ...where(c), id: z.string().uuid().parse(id) })
    if (!row) throw new FileDeliveryError('file_case_unavailable')
    return { ...row, specification: fileRefSchema.parse(row.specification) }
  }
  version(row: Pick<FileDeliveryCase, 'id' | 'projectId' | 'revision' | 'specification'>): ProjectPipelineSubjectVersion {
    return { resolverRef: refs.subject, objectKey: row.id, version: String(row.revision),
      digest: digest({ projectId: row.projectId, revision: row.revision, specification: row.specification }) }
  }
  async current(c: ProjectPipelineContext, version: ProjectPipelineSubjectVersion) {
    const row = await this.get(c, version.objectKey)
    if (canonical(this.version(row)) !== canonical(version)) throw new FileDeliveryError('file_requirement_superseded')
    await this.files.verified(c, row.specification)
    return row
  }
  private async caseGraph(c: ProjectPipelineContext, instanceId: string) {
    const graph = await this.capabilities.require(ProjectPipelinesRuntimeCapability).graph(c, instanceId)
    if (graph.projectId !== c.projectId || graph.instance.id !== instanceId || graph.historical)
      throw new FileDeliveryError('file_pipeline_instance_mismatch')
    return graph
  }
  private matchesRound(row: FileDeliveryCase, graph: ProjectPipelineGraph) {
    return graph.round.sequence === row.revision && graph.round.inputDigest === digest([this.version(row)])
  }
  private async checkInitial(c: ProjectPipelineContext, row: FileDeliveryCase, title: string, bindingId: string, bytes: Buffer) {
    const path = `${caseRoot(row.id)}/specification-v1.md`
    const specification = { path, bytes: bytes.length, sha256: bytesHash(bytes) }
    if (row.title !== title || row.bindingId !== bindingId || (!row.instanceId && row.createdById !== c.actor.userId))
      throw new FileDeliveryError('file_request_identity_conflict')
    if (row.revision === 1) {
      if (canonical(row.specification) !== canonical(specification)) throw new FileDeliveryError('file_request_identity_conflict')
    } else {
      // A revised case stores the latest file. Its original round still pins the initial requirement.
      if (!row.instanceId) throw new FileDeliveryError('file_start_receipt_conflict')
      const api = this.capabilities.require(ProjectPipelinesRuntimeCapability)
      const current = await this.caseGraph(c, row.instanceId)
      let after: string | undefined
      const cursors = new Set<string>()
      while (true) {
        const page = await api.rounds(c, row.instanceId, { after, limit: 100 })
        const first = page.items.find(item => item.runId === current.runId && item.sequence === 1)
        if (first) {
          const graph = first.id === current.roundId ? current : await api.graph(c, row.instanceId, { roundId: first.id })
          if (graph.projectId !== c.projectId || graph.instance.id !== row.instanceId || graph.runId !== current.runId ||
            graph.roundId !== first.id || !this.matchesRound({ ...row, revision: 1, specification }, graph))
            throw new FileDeliveryError('file_request_identity_conflict')
          break
        }
        if (!page.next || cursors.has(page.next)) throw new FileDeliveryError('file_original_round_unavailable')
        cursors.add(page.next)
        after = page.next
      }
    }
    await this.files.verified(c, specification)
  }
  async start(c: ProjectPipelineContext, requestKey: string, input: { title: string; requirement: string; bindingId?: string; workflow?: 'plugin' | 'package' }, commands = this.capabilities.require(ProjectPipelineCommandsRuntimeCapability)) {
    await readForStart('project_access', async () => {
      const access = await this.access(c)
      if (access.applicationKey !== TYPE.applicationKey || access.projectTypeKey !== TYPE.projectTypeKey)
        throw new FileDeliveryError('coding_project_required')
    })
    const id = identity(c.projectId, requestKey, 'package-local')
    const prior = await readForStart('case_lookup', () => this.cases.findOneBy({ ...where(c), id }))
    const existing = prior ? { id: prior.id, instanceId: prior.instanceId } : undefined
    const requested = input.workflow === 'plugin' ? PLUGIN_TEMPLATE : TEMPLATE
    let bindingId = prior?.bindingId ?? input.bindingId
    const catalog = this.capabilities.require(ProjectPipelineCatalogRuntimeCapability)
    if (!bindingId) bindingId = await readForStart('binding_selection', async () => {
      const choices: string[] = []; let after: string | undefined
      do {
        const page = await catalog.bindings(c, { after, limit: 100, protocol: 3 })
        choices.push(...page.items.filter(item => item.configuration.binding.templateRef === requested).map(item => item.id))
        after = page.next ?? undefined
      } while (after && choices.length < 2)
      if (choices.length !== 1) throw new FileDeliveryError('file_pipeline_binding_required',
        `Configure one ${requested} pipeline with independent development, verification, review and delivery Assistants, or select its exact bindingId.`)
      return choices[0]
    }, existing)
    const selectedBindingId = bindingId
    const binding = await readForStart('binding_lookup', () => catalog.binding(c, selectedBindingId, { protocol: 3 }), existing)
    await readForStart('role_validation', async () => {
      const template = binding.configuration.binding.templateRef
      if ((input.workflow && requested !== template) || (template !== TEMPLATE && template !== PLUGIN_TEMPLATE && !(prior && template === PREVIOUS_TEMPLATE)))
        throw new FileDeliveryError('file_pipeline_binding_mismatch', `Select a binding for ${requested}.`)
      const assistants = ['developer', 'verifier', 'correctness', 'security', 'review-verifier', 'delivery']
        .map(key => binding.configuration.binding.executorBindings?.[key]?.selectionKey)
      if (assistants.some(id => !id) || new Set(assistants).size !== 6)
        throw new FileDeliveryError('file_independent_assistants_required', 'Assign six distinct published role Assistants.')
    }, existing)
    const bytes = Buffer.from(input.requirement)
    if (!prior) {
      const specification = await this.files.put(c, `${caseRoot(id)}/specification-v1.md`, bytes, 'file_request_identity_conflict')
      await this.cases.createQueryBuilder().insert().values({ ...audit(c), id, createdById: c.actor.userId,
        title: input.title, revision: 1, specification, bindingId, instanceId: null }).orIgnore().execute()
    }
    // Recheck the winning row after concurrent inserts. The platform deduplicates the same triggerKey.
    const current = prior ?? await this.get(c, id)
    const check = () => this.checkInitial(c, current, input.title, input.bindingId ?? selectedBindingId, bytes)
    if (prior) await readForStart('request_identity', check, existing)
    else await check()
    if (current.instanceId) return this.progress(c, id)
    const started = await commands.start(c, {
      bindingId, context: id, triggerKey: id, title: current.title
    })
    const linked = await this.cases.update({ ...where(c), id, instanceId: IsNull() }, { instanceId: started.instanceId })
    if (linked.affected !== 1 && (await this.get(c, id)).instanceId !== started.instanceId)
      throw new FileDeliveryError('file_start_receipt_conflict')
    return { caseId: id, projectId: c.projectId, ...started, nextAction: 'observe_pipeline',
      message: 'The platform owns the pipeline. The assigned developer will delegate the Coding task; this entry turn must not duplicate it.' }
  }
  async progress(c: ProjectPipelineContext, id: string) {
    const row = await this.get(c, id)
    const graph = row.instanceId ? await this.caseGraph(c, row.instanceId) : null
    const budget = graph?.statistics?.nativeModelBudget
    // A reservation can block new admissions without any denied call in this round.
    const denied = graph?.attentions?.some(item => item.source === 'model_budget' && item.state === 'open' &&
      item.reasonCode === 'MODEL_BUDGET_EXCEEDED' && item.generation === graph.round.generation && item.inputDigest === graph.round.inputDigest)
    return { caseId: row.id, projectId: c.projectId, title: row.title, revision: row.revision,
      specification: row.specification, instanceId: row.instanceId, runId: graph?.runId,
      requirementState: graph && this.matchesRound(row, graph) ? 'current' : 'unconfirmed',
      roundSequence: graph?.round.sequence, roundId: graph?.roundId, runState: graph?.runState, roundState: graph?.round.state,
      nodes: graph?.nodes.map(node => ({ id: node.id, state: node.projection.state, executionIds: node.executionIds })),
      ...(budget ? { nativeModelBudget: budget } : {}),
      blockers: graph?.attentions, nextAction: denied ? 'report_model_budget_blocker' : 'observe_pipeline' }
  }
  async revise(c: ProjectPipelineContext, input: { caseId: string; expectedRevision: number; requirement: string }) {
    const row = await this.get(c, input.caseId), access = await this.access(c)
    if (access.role === 'assistant' && row.createdById !== c.actor.userId)
      throw new FileDeliveryError('file_rework_requires_original_coordinator')
    if (!row.instanceId) throw new FileDeliveryError('file_pipeline_not_started')
    const revision = input.expectedRevision + 1
    const bytes = Buffer.from(input.requirement)
    const path = `${caseRoot(row.id)}/specification-v${revision}.md`
    if (row.revision === input.expectedRevision) {
      const graph = await this.caseGraph(c, row.instanceId)
      if (!this.matchesRound(row, graph)) throw new FileDeliveryError('file_revision_pending',
        'The saved requirement is not confirmed by the current round. Inspect this case before submitting another revision.')
      if (graph.round.state !== 'awaiting_new_subject' || !['active', 'waiting'].includes(graph.runState))
        throw new FileDeliveryError('file_rework_not_ready', 'Finish the current round before revising this case.')
      await this.files.verified(c, row.specification)
    } else if (row.revision !== revision) throw new FileDeliveryError('file_revision_conflict')

    try {
      if (row.revision === input.expectedRevision) {
        const specification = await this.files.put(c, path, bytes, 'file_revision_conflict')
        await this.cases.update({ ...where(c), id: row.id, instanceId: row.instanceId, revision: input.expectedRevision },
          { revision, specification })
      }
      // A concurrent submitter may have saved the same revision. Only the exact winning bytes can continue.
      const current = await this.get(c, row.id)
      if (current.instanceId !== row.instanceId || current.revision !== revision || current.specification.path !== path ||
        current.specification.sha256 !== bytesHash(bytes) || current.specification.bytes !== bytes.length)
        throw new FileDeliveryError('file_revision_conflict')
      await this.files.verified(c, current.specification)
      const graph = await this.caseGraph(c, row.instanceId)
      if (this.matchesRound(current, graph))
        return { caseId: row.id, instanceId: row.instanceId, runId: graph.runId, roundId: graph.roundId,
          revision: graph.instance.revision, requirementRevision: revision }
      if (graph.round.sequence !== input.expectedRevision || graph.round.state !== 'awaiting_new_subject' ||
        !['active', 'waiting'].includes(graph.runState)) throw new FileDeliveryError('file_rework_not_ready')
      // The latest case row now points at the new file. Reconstruct the prior subject from its original path.
      const previous = await this.files.requirement(c, `${caseRoot(row.id)}/specification-v${input.expectedRevision}.md`)
      if (!this.matchesRound({ ...current, revision: input.expectedRevision, specification: previous }, graph))
        throw new FileDeliveryError('sealed_file_changed')
      const result = await this.capabilities.require(ProjectPipelineCommandsRuntimeCapability).nextRound(c, {
        instanceId: row.instanceId, requestId: identity(row.id, 'file-revision', String(revision)), expectedRevision: graph.instance.revision
      })
      if (result.instanceId !== row.instanceId || result.runId !== graph.runId || result.roundId === graph.roundId)
        throw new RevisionUnconfirmed(new FileDeliveryError('file_round_receipt_mismatch'))
      return { caseId: row.id, ...result, requirementRevision: revision }
    } catch (error) {
      if (error instanceof FileDeliveryError || error instanceof RevisionUnconfirmed) throw error
      throw new RevisionUnconfirmed(error)
    }
  }
  async begin(c: ProjectPipelineOperationContext, phase: string) {
    const parsed = contextSchema.parse(c)
    const row = await this.current(c, parsed.subjects[0])
    await this.operations.createQueryBuilder().insert().values({ ...audit(c), id: c.work.operationId,
      caseId: row.id, phase, context: parsed, outputs: null, runtimeScope: null, runtimeBinding: null }).orIgnore().execute()
    const saved = await this.operation(c, c.work.operationId)
    if (saved.phase !== phase || saved.caseId !== row.id || canonical(saved.context) !== canonical(parsed))
      throw new FileDeliveryError('file_operation_identity_conflict')
    return saved
  }
  async operation(c: ProjectPipelineContext, id: string) {
    await this.access(c)
    const row = await this.operations.findOneBy({ ...where(c), id: z.string().uuid().parse(id) })
    if (!row) throw new FileDeliveryError('file_operation_unavailable')
    return { ...row, context: contextSchema.parse(row.context), outputs: row.outputs ? outputsSchema.parse(row.outputs) : null }
  }
  private async graph(c: ProjectPipelineContext, work: ProjectPipelineOperationContext['work']) {
    const graph = await this.caseGraph(c, work.instanceId)
    if (graph.runId !== work.runId || graph.roundId !== work.roundId || graph.round.inputDigest !== work.inputDigest ||
      graph.round.generation !== work.generation || graph.round.state !== 'active' || !['active', 'waiting'].includes(graph.runState))
      throw new FileDeliveryError('file_operation_not_active')
    return graph
  }
  async active(c: ProjectPipelineContext, row: Awaited<ReturnType<FileDeliveryStore['operation']>>,
    mode: 'collect' | 'reconcile' = 'collect') {
    await this.current(c, row.context.subjects[0])
    const graph = await this.graph(c, row.context.work)
    const node = graph.nodes.find(item => item.id === row.context.work.nodeInstanceId)
    // Only the host's authorized recovery callback may finish a failed implementation.
    const state = node?.projection.state
    if (state?.freshness !== 'current') throw new FileDeliveryError('file_operation_not_active')
    const allowed = mode === 'reconcile'
      ? row.phase === 'implementation' && row.context.executor && state.lifecycle === 'failed'
      : !['completed', 'cancelled', 'failed'].includes(state.lifecycle)
    if (!allowed) throw new FileDeliveryError('file_operation_not_active')
    return graph
  }
  async checkReviewedInputs(c: ProjectPipelineOperationContext, active?: ProjectPipelineGraph) {
    // A new attempt in the same round can supersede a report without changing the head SHA.
    const graph = active ?? await this.graph(c, c.work)
    for (const [port, nodeKey] of Object.entries({ candidate: 'implementation', verification: 'verify', review: 'review-verify' })) {
      const input = c.inputs[port]
      if (input?.kind !== 'evidence' || !graph.nodes.some(({ projection }) =>
        projection.nodeKey === nodeKey && projection.state.freshness === 'current' && projection.state.lifecycle === 'completed' &&
        projection.evidence.some(ref => canonical(ref) === canonical(input.value))))
        throw new FileDeliveryError('file_evidence_superseded')
    }
  }
  private checkOperation(c: ProjectPipelineOperationContext, saved: ProjectPipelineOperationContext) {
    if (canonical(saved.work) !== canonical(c.work) || canonical(saved.subjects) !== canonical(c.subjects) ||
      canonical(saved.inputs) !== canonical(c.inputs)) throw new FileDeliveryError('file_operation_identity_conflict')
  }
  async seal(c: ProjectPipelineOperationContext, values: Record<string, { schemaRef: string; value: ProjectPipelineJsonValue }>,
    mode: 'collect' | 'reconcile' = 'collect',
    registration?: NonNullable<Awaited<ReturnType<typeof recoverDispatch>>>['registration']) {
    const row = await this.operation(c, c.work.operationId)
    if (registration && (mode !== 'reconcile' || row.phase !== 'implementation' ||
      registration.runtimeBinding.dispatch?.operationId !== row.id)) throw new FileDeliveryError('file_operation_identity_conflict')
    this.checkOperation(c, row.context)
    const root = operationRoot(row.caseId, row.id)
    const outputs: z.output<typeof outputsSchema> = {}
    for (const [port, output] of Object.entries(values)) {
      if (!/^[a-z][a-z0-9_-]*$/.test(port)) throw new FileDeliveryError('file_port_invalid')
      await this.files.verifyOutput(c, row.id, root, output.schemaRef, output.value)
      outputs[port] = { schemaRef: output.schemaRef,
        file: await this.files.putJson(c, `${root}/sealed/${port}.json`, output.value) }
    }
    if (row.outputs && !registration) {
      if (canonical(row.outputs) !== canonical(outputs)) throw new FileDeliveryError('file_evidence_immutable')
      return this.references(row.id, row.outputs)
    }
    const graph = await this.active(c, row, mode)
    if (row.phase === 'deliver') await this.checkReviewedInputs(c, graph)
    // A recovered dispatch becomes visible only together with its fully verified candidate.
    await this.operations.update({ ...where(c), id: row.id, outputs: IsNull(),
      ...(registration ? { runtimeBinding: IsNull(), runtimeScope: IsNull() } : {}) }, { outputs, ...registration })
    const saved = await this.operation(c, row.id)
    if (registration && (!isDeepStrictEqual(saved.runtimeScope, registration.runtimeScope) ||
      !isDeepStrictEqual(saved.runtimeBinding, registration.runtimeBinding)))
      throw new FileDeliveryError('file_dispatch_already_registered')
    if (!saved.outputs || canonical(saved.outputs) !== canonical(outputs)) throw new FileDeliveryError('file_evidence_immutable')
    return this.references(row.id, saved.outputs)
  }
  references(operationId: string, outputs: z.output<typeof outputsSchema>) {
    return Object.fromEntries(Object.entries(outputs).map(([port, output]) => [port, {
      resolverRef: refs.evidence, objectKey: `${operationId}:${port}`, version: output.file.sha256,
      digest: output.file.sha256, schemaRef: output.schemaRef, producerOperationId: operationId
    } satisfies ProjectPipelineEvidenceRef]))
  }
  async read(c: ProjectPipelineContext, ref: ProjectPipelineEvidenceRef) {
    const [id, port, extra] = ref.objectKey.split(':')
    if (extra || !port) throw new FileDeliveryError('file_evidence_invalid')
    const row = await this.operation(c, id), output = row.outputs?.[port]
    if (!output || canonical(this.references(id, { [port]: output })[port]) !== canonical(ref))
      throw new FileDeliveryError('file_evidence_invalid')
    return this.files.json(c, output.file, output.schemaRef)
  }
  async input(c: ProjectPipelineOperationContext, port: keyof typeof producers | 'review') {
    const input = c.inputs[port]
    if (input?.kind !== 'evidence') throw new FileDeliveryError('file_input_missing', `Missing evidence port: ${port}`)
    const ref = input.value
    if (!ref.producerOperationId) throw new FileDeliveryError('file_evidence_invalid')
    if (port === 'review') {
      if (ref.schemaRef !== refs.findings) throw new FileDeliveryError('file_evidence_invalid')
    } else {
      const expected = producers[port]
      if (ref.resolverRef !== refs.evidence || ref.schemaRef !== expected.schema ||
        ref.objectKey !== `${ref.producerOperationId}:${port}`) throw new FileDeliveryError('file_evidence_invalid')
      const producer = await this.operation(c, ref.producerOperationId)
      const work = producer.context.work
      if (producer.phase !== expected.phase || work.operationId !== producer.id ||
        producer.caseId !== c.subjects[0].objectKey || canonical(producer.context.subjects) !== canonical(c.subjects) ||
        work.instanceId !== c.work.instanceId || work.runId !== c.work.runId || work.roundId !== c.work.roundId ||
        work.generation !== c.work.generation || work.inputDigest !== c.work.inputDigest ||
        (port === 'verification' && (!producer.context.inputs.candidate || !c.inputs.candidate ||
          canonical(producer.context.inputs.candidate) !== canonical(c.inputs.candidate))))
        throw new FileDeliveryError(port === 'dispatch' ? 'file_dispatch_superseded' : 'file_evidence_superseded')
    }
    const value = await this.capabilities.require(ProjectPipelineEvidenceRuntimeCapability).read(c, ref)
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
      value[port === 'review' ? 'reviewId' : 'operationId'] !== ref.producerOperationId)
      throw new FileDeliveryError('file_evidence_invalid')
    return value
  }
  async delivery(c: ProjectPipelineContext, operationId: string) {
    const readable = await this.capabilities.require(ProjectAccessRuntimeCapability).listReadable({
      actor: c.actor, projectIds: [c.projectId]
    })
    if (!readable.length) throw new FileDeliveryError('file_delivery_unavailable')
    const row = await this.operations.findOneBy({ ...where(c), id: z.string().uuid().parse(operationId), phase: 'deliver' })
    const output = row?.outputs ? outputsSchema.parse(row.outputs).delivery : undefined
    if (!row || !output || output.schemaRef !== refs.deliverySchema) throw new FileDeliveryError('file_delivery_unavailable')
    const root = operationRoot(row.caseId, row.id)
    const receipt = storedDelivery(await this.files.json(c, output.file, output.schemaRef), root)
    if (receipt.operationId !== operationId) throw new FileDeliveryError('file_delivery_unavailable')
    return { receipt, directory: `${root}/delivery/`, reference: this.references(operationId, { delivery: output }).delivery }
  }
  // Reconciliation reads only the original sealed output. A draft in work/ is never a receipt.
  async reconcile(c: ProjectPipelineAssistantContext, phase: 'verify' | 'deliver', candidateDigest: string) {
    const row = await this.operation(c, c.work.operationId)
    const actor = { ...row.context.actor, userId: row.context.executor?.userId ?? row.context.actor.userId }
    if (row.phase !== phase || row.caseId !== c.subjects[0]?.objectKey || !row.context.executor ||
      canonical({ ...row.context, actor }) !== canonical(contextSchema.parse(c)))
      throw new FileDeliveryError('file_operation_identity_conflict')
    const port = phase === 'verify' ? 'verification' : 'delivery'
    const schema = phase === 'verify' ? refs.verificationSchema : refs.deliverySchema
    if (row.outputs && (Object.keys(row.outputs).length !== 1 || row.outputs[port]?.schemaRef !== schema))
      throw new FileDeliveryError('file_evidence_invalid')
    return this.verifiedOutputs(c, row, candidateDigest)
  }
  async collect(c: ProjectPipelineOperationContext) {
    return this.verifiedOutputs(c, await this.operation(c, c.work.operationId))
  }
  private async verifiedOutputs(c: ProjectPipelineOperationContext,
    row: Awaited<ReturnType<FileDeliveryStore['operation']>>, candidateDigest?: string) {
    await this.current(c, c.subjects[0])
    this.checkOperation(c, row.context)
    if (!row.outputs) return null
    for (const output of Object.values(row.outputs)) {
      const root = operationRoot(row.caseId, row.id)
      const value = await this.files.json(c, output.file, output.schemaRef)
      if (candidateDigest !== undefined && (!value || typeof value !== 'object' || Array.isArray(value) ||
        value.candidateDigest !== candidateDigest)) throw new FileDeliveryError('file_verification_candidate_mismatch')
      await this.files.verifyOutput(c, row.id, root, output.schemaRef,
        output.schemaRef === refs.deliverySchema ? storedDelivery(value, root) : value)
    }
    return this.references(row.id, row.outputs)
  }
}
