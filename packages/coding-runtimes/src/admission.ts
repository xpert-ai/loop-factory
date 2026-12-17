import { z } from 'zod/v3'
import { ForbiddenException } from '@nestjs/common'
import { SandboxTerminalErrorCode } from '@xpert-ai/contracts'
import type { AgentRuntimeHandle, AgentRuntimeObservation } from '@xpert-ai/plugin-sdk'

// This receipt records a rejected launch, never a sandbox process or a completed coding task.
const rejectionSchema = z.object({ version: z.literal(1), invocationId: z.string().uuid(),
  code: z.enum(['sandbox_capability_unavailable', SandboxTerminalErrorCode.SandboxDisabled]) }).strict()
const messages = {
  sandbox_capability_unavailable: 'Coding CLI did not start: the selected Runtime binding has no authorized sandbox process capability. '
    + 'Select the current managed sandbox runtime for this CLI from project_list_task_runtimes; do not reuse a manually created binding.',
  [SandboxTerminalErrorCode.SandboxDisabled]: 'Coding CLI did not start: Sandbox is not enabled for this conversation (sandbox_disabled).'
}

export function rejectedPreparation(invocationId: string, error: unknown): AgentRuntimeObservation {
  // Only a definitive denial at prepare time proves this invocation could not launch.
  if (!(error instanceof ForbiddenException)) throw error
  const response = error.getResponse()
  if (typeof response !== 'object' || !('code' in response) || response.code !== SandboxTerminalErrorCode.SandboxDisabled)
    throw error
  return rejectedLaunch(invocationId, SandboxTerminalErrorCode.SandboxDisabled)
}

export function rejectedLaunch(invocationId: string,
  code: z.infer<typeof rejectionSchema>['code'] = 'sandbox_capability_unavailable'): AgentRuntimeObservation {
  const admission = rejectionSchema.parse({ version: 1, invocationId, code })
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
  return { status: outcome, handle, error: messages[admission.code], controlEvidence: {
    version: 1, source: 'provider', subject: { kind: 'invocation', id: invocationId }, scope: 'operation',
    state: 'settled', outcome, sessionId: handle.sessionId, runId: handle.runId,
    receiptKey: `admission:${invocationId}:${admission.code}`, observedAt: new Date().toISOString()
  } }
}
