import { z } from 'zod/v3'
import type { CodingIntegrations } from '@loopfactory/runtimes/extensions'
import { executionControlEvidenceSchema, executionRuntimeTargetsEqual } from '@xpert-ai/contracts'
import type { AgentInvocation, RuntimeCapabilityKey } from '@xpert-ai/plugin-sdk'
import { dispatchSchema, pathSchema, type runtimeScopeSchema } from './contracts'

// Type-only dependency on the shared runtime module.
// The public capability ID is resolved by the host; no second executor or registry is installed here.
export const codingIntegrations: RuntimeCapabilityKey<Pick<CodingIntegrations, 'sources' | 'pin' | 'readHandoff' | 'projectSource'>> = { id: 'loopfactory_runtimes.integrations' }
export const targetSchema = z.object({ bindingId: z.string().min(1), provider: z.string().min(1),
  reference: z.string().min(1), revision: z.string().min(1) }).strict()
export const runtimeBindingSchema = z.object({ version: z.literal(1), target: targetSchema,
  dispatch: dispatchSchema.optional(),
  contribution: z.object({ id: z.string().min(1), contractVersion: z.literal(1), source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('builtin'), scopeKey: z.string().min(1) }).strict(),
    z.object({ kind: z.literal('plugin'), scopeKey: z.string().min(1), pluginName: z.string().min(1), pluginVersion: z.string().min(1) }).strict()
  ]) }).strict() }).strict()
export const evidenceSchema = z.object({ invocationId: z.string().uuid(), directory: pathSchema,
  decision: z.enum(['completed','blocked','needs_input']), summary: z.string().max(12000),
  artifacts: z.array(z.object({ path: pathSchema, sha256: z.string().regex(/^[a-f0-9]{64}$/),
    bytes: z.number().int().nonnegative().max(4*1024*1024) }).strict()).max(128)
}).strict().refine(value=>new Set(value.artifacts.map(file=>file.path)).size===value.artifacts.length)

// The scoped host API normalizes resumed parent execution IDs to the first attempt.
export function matchesInvocation(scope: z.output<typeof runtimeScopeSchema>, id: string, invocation: AgentInvocation) {
  const actual = invocation.scope
  return invocation.id === id && actual.tenantId === scope.tenantId && actual.organizationId === scope.organizationId &&
    actual.userId === scope.userId && actual.projectId === scope.projectId && actual.workspaceId === scope.workspaceId &&
    actual.conversationId === scope.conversationId && actual.callerXpertId === scope.xpertId && actual.callerAgentKey === scope.agentKey
}

// A stop acknowledgement or a receipt from a different attempt cannot close this subscription.
export function matchesControl(invocation: AgentInvocation) {
  if (!invocation.controlEvidence) return true
  const parsed = executionControlEvidenceSchema.safeParse(invocation.controlEvidence)
  if (!parsed.success) return false
  const control = parsed.data
  if (control.source === 'platform') return invocation.controlAdapter === 'native-assistant-task' &&
    control.subject.kind === 'execution' && control.subject.id === invocation.handle?.runId
  if (control.subject.kind !== 'invocation' || control.subject.id !== invocation.id) return false
  if (control.state !== 'settled') return true
  if (control.outcome !== invocation.status) return false
  if (control.source === 'host_admission') return !invocation.handle
  if (control.source === 'native_graph')
    return invocation.controlAdapter === 'native-graph' && !invocation.handle && !invocation.executionTarget
  return control.sessionId === invocation.handle?.sessionId && control.runId === invocation.handle?.runId &&
    (invocation.completionEvidence !== 2 || !!control.target) &&
    (!control.target || executionRuntimeTargetsEqual(control.target, invocation.executionTarget))
}
