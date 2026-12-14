import { HttpException } from '@nestjs/common'
import { z } from 'zod/v3'
import { FileDeliveryError } from './contracts'

const platformProblem = z.object({ code: z.string().regex(/^[A-Z][A-Z0-9_]{0,100}$/) })
type ReadPhase = 'project_access' | 'case_lookup' | 'binding_selection' | 'binding_lookup' | 'role_validation' | 'request_identity'
type ExistingCase = { id: string; instanceId: string | null }

/** Only read-only preparation can prove this call made no changes; earlier attempts may still exist. */
export class FileDeliveryStartReadError extends Error {
  constructor(readonly phase: ReadPhase, readonly original: unknown, readonly existingCase?: ExistingCase) {
    super(original instanceof Error ? original.message : 'File delivery preparation failed')
  }
}

export async function readForStart<T>(phase: ReadPhase, action: () => Promise<T>, existingCase?: ExistingCase): Promise<T> {
  try { return await action() }
  catch (error) { throw new FileDeliveryStartReadError(phase, error, existingCase) }
}

export function startFailure(error: unknown, requestKey: string, expectedCaseId?: string) {
  const prepared = error instanceof FileDeliveryStartReadError ? error : undefined
  const cause = prepared?.original ?? error
  const status = cause instanceof HttpException ? cause.getStatus() : undefined
  const platform = cause instanceof HttpException
    ? platformProblem.safeParse(cause.getResponse()) : undefined
  const contextMissing = cause instanceof FileDeliveryError && ['file_project_conversation_required', 'file_pipeline_runtime_unavailable'].includes(cause.code)
  const unavailableBinding = prepared?.phase === 'binding_lookup' && status === 404
  const denied = status === 401 || status === 403
  const configurationIssue = !!prepared && (unavailableBinding || (cause instanceof FileDeliveryError && [
    'file_pipeline_binding_required', 'file_pipeline_binding_mismatch', 'file_independent_assistants_required'
  ].includes(cause.code)))
  const existing = prepared?.existingCase
  return {
    ok: false,
    code: unavailableBinding ? 'file_pipeline_binding_unavailable' : cause instanceof FileDeliveryError ? cause.code
      : platform?.success ? platform.data.code : status ? `file_platform_http_${status}` : 'file_start_failed',
    phase: prepared?.phase ?? (contextMissing ? 'project_context' : 'start'),
    outcome: prepared || contextMissing ? 'not_applied' : 'unknown',
    requestKey,
    ...(status ? { platformStatus: status } : {}),
    ...(platform?.success ? { platformCode: platform.data.code } : {}),
    ...(existing ? { caseId: existing.id, instanceId: existing.instanceId } : {}),
    nextAction: denied ? 'report_access_denied' : existing ? 'read_existing_case'
      : configurationIssue ? 'inspect_configuration' : contextMissing ? 'select_project' : 'inspect_request_outcome',
    ...(configurationIssue && !denied && !existing ? {
      inspection: { tool: 'loopfactory_preflight', arguments: {} }
    } : !denied && (existing || (!prepared && !contextMissing && expectedCaseId)) ? {
      inspection: { tool: 'file_delivery_get', arguments: { caseId: existing?.id ?? expectedCaseId } }
    } : {}),
    message: unavailableBinding
      ? 'The supplied binding is unavailable in the current authorized Project. This does not prove that the Project lacks configuration or that access is denied.'
      : cause instanceof FileDeliveryError ? cause.message : denied ? 'The platform denied this operation in the current actor scope.'
        : 'The operation failed. Use its phase, status and persisted evidence to determine the cause; do not infer missing configuration or permissions.',
    retryGuidance: denied ? 'Preserve the current scope and report the access restriction; do not bypass it.'
      : existing ? 'An earlier case exists. Read it with file_delivery_get before further action; preserve its requestKey and binding.'
        : configurationIssue ? 'This call made no changes. Inspect current configuration without the rejected bindingId. When correcting this request, omit bindingId when exactly one binding exists, or use a real choice returned by inspection. Preserve requestKey and the full requirement; never silently replace a user-selected binding.'
          : prepared || contextMissing ? 'This call made no changes. Correct the reported prerequisite or report the actual failure; preserve requestKey.'
            : 'The outcome may include saved work. Inspect the deterministic case lookup for this request; it does not prove a case exists. If inspection cannot establish the outcome, report that uncertainty. Do not create a replacement requestKey or assume that no pipeline started.'
  }
}

// A saved requirement and a confirmed round are distinct facts.
export class RevisionUnconfirmed extends Error {
  constructor(readonly original: unknown) { super('file_revision_unconfirmed') }
}

export function revisionFailure(error: RevisionUnconfirmed, caseId: string, expectedRevision: number) {
  const cause = error.original
  const status = cause instanceof HttpException ? cause.getStatus() : undefined
  const denied = status === 401 || status === 403
  const problem = cause instanceof HttpException
    ? platformProblem.safeParse(cause.getResponse()) : undefined
  return {
    ok: false, code: 'file_revision_unconfirmed', outcome: 'unknown', caseId, expectedRevision,
    ...(status ? { platformStatus: status } : {}),
    ...(problem?.success ? { platformCode: problem.data.code } : {}),
    nextAction: denied ? 'report_access_denied' : 'read_existing_case',
    ...(!denied ? { inspection: { tool: 'file_delivery_get', arguments: { caseId } } } : {}),
    message: 'The revised requirement may be saved. The new round has not been confirmed.',
    retryGuidance: denied ? 'Report the access restriction. Do not change the actor or project.'
      : 'Check the current round and requirementState. Preserve the original expectedRevision and complete requirement for any authorized retry. Do not submit a later revision while the outcome is unknown.'
  }
}
