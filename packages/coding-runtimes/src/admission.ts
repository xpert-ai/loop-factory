import { z } from 'zod/v3'
import type { AgentRuntimeHandle, AgentRuntimeObservation } from '@xpert-ai/plugin-sdk'

// This receipt records a rejected launch, never a sandbox process or a completed coding task.
const rejectionSchema = z.object({ version: z.literal(1), invocationId: z.string().uuid(),
  code: z.literal('sandbox_capability_unavailable') }).strict()
const message = 'Coding CLI did not start: the selected Runtime binding has no authorized sandbox process capability. '
  + 'Select the current managed sandbox runtime for this CLI from project_list_task_runtimes; do not reuse a manually created binding.'

export function rejectedLaunch(invocationId: string): AgentRuntimeObservation {
  const admission = rejectionSchema.parse({ version: 1, invocationId, code: 'sandbox_capability_unavailable' })
  const handle = { sessionId: `admission:${invocationId}`, runId: invocationId, metadata: { admission } }
  return rejectionObservation(handle, invocationId)!
}

export function rejectionObservation(handle: AgentRuntimeHandle, invocationId: string,
  outcome: 'failed' | 'cancelled' = 'failed'): AgentRuntimeObservation | undefined {
  if (handle.metadata?.admission === undefined) return undefined
  const admission = rejectionSchema.parse(handle.metadata.admission)
  if (admission.invocationId !== invocationId || handle.runId !== invocationId ||
    handle.sessionId !== `admission:${invocationId}` || handle.metadata?.sandbox !== undefined)
    throw new Error('Runtime admission receipt does not belong to this invocation.')
  return { status: outcome, handle, error: message, controlEvidence: {
    version: 1, source: 'provider', subject: { kind: 'invocation', id: invocationId }, scope: 'operation',
    state: 'settled', outcome, sessionId: handle.sessionId, runId: handle.runId,
    receiptKey: `admission:${invocationId}:sandbox_capability_unavailable`, observedAt: new Date().toISOString()
  } }
}
