import { Injectable } from '@nestjs/common'
import { z } from 'zod/v3'
import { projectPipelineSubjectVersionSchema, type ProjectPipelineJsonValue, type ProjectPipelineEvidenceRef,
  type ProjectPipelineSubjectVersion, type ProjectPipelineOperationReceipt } from '@xpert-ai/contracts'
import { ProjectPipelineRuntimeAdapterProvider as Adapter, type ProjectPipelineContext,
  type ProjectPipelineOperationContext, type ProjectPipelineAssistantContext, type ProjectPipelineOutputRejection } from '@xpert-ai/plugin-sdk'
import { deliveryCards } from './delivery-view'
import { canonical } from '../constants'
import { FileDeliveryStore } from './store'
import { FileDeliveryStages } from './stages'
import { FileImplementation } from './implementation'
import { refs, dispatchSchema, candidateSchema, verificationSchema, deliverySchema, FileDeliveryError } from './contracts'

@Injectable() @Adapter('subject', refs.subject)
export class FileSubject {
  readonly kind = 'subject'; readonly ref = refs.subject
  constructor(private readonly store: FileDeliveryStore) {}
  async resolve(c: ProjectPipelineContext, key: ProjectPipelineJsonValue) {
    const row = await this.store.get(c, z.string().uuid().parse(key))
    await this.store.files.verified(c, row.specification)
    return this.store.version(row)
  }
  async checkCurrent(c: ProjectPipelineContext, value: ProjectPipelineSubjectVersion) {
    try { await this.store.current(c, value); return true }
    catch (error) {
      if (error instanceof FileDeliveryError && error.code === 'file_requirement_superseded') return false
      throw error
    }
  }
}
@Injectable() @Adapter('schema', refs.subjectSchema)
export class FileSubjectSchema {
  readonly kind = 'schema'; readonly ref = refs.subjectSchema
  parse(value: unknown) { return projectPipelineSubjectVersionSchema.parse(value) }
}
@Injectable() @Adapter('schema', refs.dispatchSchema)
export class FileDispatchSchema {
  readonly kind = 'schema'; readonly ref = refs.dispatchSchema
  parse(value: unknown) { return dispatchSchema.parse(value) }
}
@Injectable() @Adapter('schema', refs.candidateSchema)
export class FileCandidateSchema {
  readonly kind = 'schema'; readonly ref = refs.candidateSchema
  parse(value: unknown) { return candidateSchema.parse(value) }
}
@Injectable() @Adapter('schema', refs.verificationSchema)
export class FileVerificationSchema {
  readonly kind = 'schema'; readonly ref = refs.verificationSchema
  parse(value: unknown) { return verificationSchema.parse(value) }
}
@Injectable() @Adapter('schema', refs.deliverySchema)
export class FileExportSchema {
  readonly kind = 'schema'; readonly ref = refs.deliverySchema
  parse(value: unknown) { return deliverySchema.parse(value) }
}
@Injectable() @Adapter('evidence', refs.evidence)
export class FileEvidence {
  readonly kind = 'evidence'; readonly ref = refs.evidence
  constructor(private readonly store: FileDeliveryStore) {}
  read(c: ProjectPipelineContext, ref: ProjectPipelineEvidenceRef) { return this.store.read(c, ref) }
}
// Only confirmed contract failures are final. Access and transport failures stay observable.
class RejectedOutput extends Error implements ProjectPipelineOutputRejection {
  readonly kind = 'pipeline_output_rejected' as const
  constructor(readonly code: string) { super(code) }
}
async function collectOutput(store: FileDeliveryStore, c: ProjectPipelineAssistantContext) {
  try { return await store.collect(c) }
  catch (error) {
    if (error instanceof FileDeliveryError) throw new RejectedOutput(error.code)
    throw error
  }
}

@Injectable() @Adapter('assistant_operation', refs.dispatch)
export class FileDispatch {
  readonly kind = 'assistant_operation'; readonly ref = refs.dispatch
  constructor(private readonly stages: FileDeliveryStages, private readonly store: FileDeliveryStore) {}
  prepare(c: ProjectPipelineAssistantContext) { return this.stages.prepare(c, 'dispatch') }
  collect(c: ProjectPipelineAssistantContext) { return collectOutput(this.store, c) }
}
@Injectable() @Adapter('assistant_operation', refs.implementationOperation)
export class FileImplementationOperation {
  readonly kind = 'assistant_operation'; readonly ref = refs.implementationOperation
  constructor(private readonly stages: FileDeliveryStages, private readonly implementation: FileImplementation) {}
  prepare(c: ProjectPipelineAssistantContext) { return this.stages.prepare(c, 'implementation') }
  async collect(c: ProjectPipelineAssistantContext) {
    const receipt = await this.implementation.collect(c, 'collect')
    if (receipt.status === 'succeeded') return receipt.outputs
    // Only a matching settled failure permits a fresh attempt. Throwing an
    // ordinary error leaves the host observing this same operation and invocation.
    if (receipt.status === 'failed') throw new RejectedOutput(receipt.code)
    throw new FileDeliveryError(receipt.status === 'cancelled' ? 'file_implementation_cancelled'
      : receipt.code ?? 'file_implementation_unconfirmed')
  }
  async reconcile(c: ProjectPipelineAssistantContext) {
    const receipt = await this.implementation.collect(c, 'reconcile')
    return receipt.status === 'succeeded' ? receipt.outputs : null
  }
}
@Injectable() @Adapter('assistant_operation', refs.verify)
export class FileVerify {
  readonly kind = 'assistant_operation'; readonly ref = refs.verify
  constructor(private readonly stages: FileDeliveryStages, private readonly store: FileDeliveryStore) {}
  prepare(c: ProjectPipelineAssistantContext) { return this.stages.prepare(c, 'verify') }
  collect(c: ProjectPipelineAssistantContext) { return collectOutput(this.store, c) }
  async reconcile(c: ProjectPipelineAssistantContext) {
    return this.store.reconcile(c, 'verify', (await this.stages.candidate(c)).candidateDigest)
  }
}
@Injectable() @Adapter('assistant_operation', refs.deliver)
export class FileExport {
  readonly kind = 'assistant_operation'; readonly ref = refs.deliver
  constructor(private readonly stages: FileDeliveryStages, private readonly store: FileDeliveryStore) {}
  prepare(c: ProjectPipelineAssistantContext) { return this.stages.prepare(c, 'deliver') }
  async resourceCards(c: ProjectPipelineAssistantContext, outputs: Record<string, ProjectPipelineEvidenceRef>) {
    if (!outputs.delivery) return []
    const { reference } = await this.store.delivery(c, c.work.operationId)
    if (canonical(reference) !== canonical(outputs.delivery)) throw new FileDeliveryError('file_evidence_invalid')
    return deliveryCards(this.store, c, c.work.operationId)
  }
  collect(c: ProjectPipelineAssistantContext) { return collectOutput(this.store, c) }
  async reconcile(c: ProjectPipelineAssistantContext) {
    return this.store.reconcile(c, 'deliver', (await this.stages.candidate(c)).candidateDigest)
  }
}
@Injectable() @Adapter('subscription', refs.implementationSubscription)
export class FileImplementationSubscription {
  readonly kind = 'subscription'; readonly ref = refs.implementationSubscription
  constructor(private readonly implementation: FileImplementation) {}
  execute(c: ProjectPipelineOperationContext) { return this.inspect(c) }
  async inspect(c: ProjectPipelineOperationContext, receiptKey?: string): Promise<ProjectPipelineOperationReceipt> {
    try { return await this.implementation.observe(c, false, receiptKey) }
    catch (error) {
      // Confirmed invalid domain output cannot become an endlessly pending execution.
      // Infrastructure/authorization errors remain uncertain and retain their cause.
      if (error instanceof FileDeliveryError || error instanceof z.ZodError || error instanceof SyntaxError)
        return { status: 'failed', receiptKey: c.work.operationId,
          code: error instanceof FileDeliveryError ? error.code : 'file_handoff_invalid' }
      throw error
    }
  }
  cancel(c: ProjectPipelineOperationContext, receiptKey?: string) { return this.implementation.observe(c, true, receiptKey) }
}
@Injectable() @Adapter('operation', refs.snapshot)
export class FileReviewInput {
  readonly kind = 'operation'; readonly ref = refs.snapshot
  constructor(private readonly stages: FileDeliveryStages, private readonly store: FileDeliveryStore) {}
  async execute(c: ProjectPipelineOperationContext): Promise<ProjectPipelineOperationReceipt> {
    await this.store.begin(c, 'review-input')
    const candidate = await this.stages.candidate(c)
    if (candidate.decision !== 'completed' || !candidate.bundle) throw new FileDeliveryError('file_candidate_not_ready')
    const outputs = await this.store.seal(c, { snapshot: { schemaRef: refs.reviewBundle,
      value: await this.store.files.reviewBundle(c, candidate.bundle) } })
    return { status: 'succeeded', receiptKey: c.work.operationId, outputs }
  }
  inspect(c: ProjectPipelineOperationContext) { return this.execute(c) }
}
@Injectable() @Adapter('policy', refs.implementationOutcome)
export class FileImplementationOutcome {
  readonly kind = 'policy'; readonly ref = refs.implementationOutcome
  constructor(private readonly stages: FileDeliveryStages) {}
  async evaluate(c: ProjectPipelineOperationContext) {
    const candidate = await this.stages.candidate(c)
    if (candidate.decision !== 'completed') return { status: 'blocked' as const, code: `file_implementation_${candidate.decision}` }
    return { status: 'decided' as const, outcome: 'ready', evidence: Object.values(c.inputs)
      .flatMap(input => input.kind === 'evidence' ? [input.value] : []) }
  }
}
@Injectable() @Adapter('policy', refs.readiness)
export class FileReadiness {
  readonly kind = 'policy'; readonly ref = refs.readiness
  constructor(private readonly stages: FileDeliveryStages) {}
  evaluate(c: ProjectPipelineOperationContext) { return this.stages.readiness(c) }
}
export const fileAdapters = [FileSubject, FileSubjectSchema, FileDispatchSchema, FileCandidateSchema,
  FileVerificationSchema, FileExportSchema, FileEvidence, FileDispatch, FileImplementationOperation, FileVerify, FileExport,
  FileImplementationSubscription, FileReviewInput, FileImplementationOutcome, FileReadiness]
