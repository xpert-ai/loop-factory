import type { ProjectTaskAcceptanceReceipt } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import { digest } from './constants'
import { conflict } from './errors'
import { hashSchema, type DeliveryEvidence } from './schemas'

const review = z.object({
  mode: z.literal('execution'),
  executionId: z.string().uuid(),
  reportDigest: hashSchema
})

export function requireAcceptance(projectId: string, taskId: string, receipt: ProjectTaskAcceptanceReceipt | null) {
  if (!receipt) throw conflict('CODING_FORMAL_ACCEPTANCE_NOT_SUBMITTED')
  if (receipt.projectId !== projectId || receipt.taskId !== taskId) throw conflict('CODING_ARTIFACT_SCOPE_MISMATCH')
  const parsed = review.safeParse(receipt.review)
  if (!parsed.success) throw conflict('CODING_EXECUTION_REVIEW_REQUIRED')
  return { ...receipt, review: parsed.data }
}

export type Acceptance = ReturnType<typeof requireAcceptance>

// A host decision covers the entire set of immutable outputs, independent of enumeration order.
export function acceptanceDigest(receipt: Acceptance) {
  return digest({
    projectId: receipt.projectId,
    taskId: receipt.taskId,
    taskRevision: receipt.taskRevision,
    conversationId: receipt.conversationId,
    decisionId: receipt.decisionId,
    review: receipt.review,
    artifacts: receipt.artifacts.map(({ artifactId, versionId }) => [artifactId, versionId].join('/')).sort()
  })
}

export function assertAcceptedResult(receipt: Acceptance, evidence: DeliveryEvidence, conversationId: string) {
  if (
    receipt.conversationId !== conversationId ||
    receipt.taskId !== evidence.taskId ||
    receipt.taskRevision !== evidence.taskRevision ||
    receipt.decisionId !== evidence.decisionId ||
    receipt.review.executionId !== evidence.reviewExecutionId ||
    (evidence.acceptanceDigest && acceptanceDigest(receipt) !== evidence.acceptanceDigest) ||
    evidence.artifacts.some(
      (file) => !receipt.artifacts.some((ref) => ref.artifactId === file.artifactId && ref.versionId === file.versionId)
    )
  )
    throw conflict('CODING_SOURCE_ACCEPTANCE_CHANGED')
}
