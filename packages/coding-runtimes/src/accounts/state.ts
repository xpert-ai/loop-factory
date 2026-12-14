import { z } from 'zod/v3'
import { createHash } from 'node:crypto'
import { actorSchema } from '../extensions/schemas.js'
import type { CodingActor } from '../contracts.js'

export const localAgentSchema = z.enum(['codex', 'claude'])
export type LocalAgent = z.infer<typeof localAgentSchema>
export const agentSchema = z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9._-]*$/)
export const accountIdSchema = z.string().uuid()
export const accountLabelSchema = z.string().trim().min(1).max(100)
export const operationReceiptSchema = z.object({ version: z.literal(1), operationId: z.string().uuid(), processId: z.string().uuid(),
  environmentId: z.string().min(1), provider: z.string().min(1), workspacePath: z.string().startsWith('/') }).strict()
export const privateFilesSchema = z.object({ version: z.literal(1), environmentId: z.string().min(1), processId: z.string().min(1),
  generation: z.string().min(1), attachmentId: z.string().min(1), directory: z.string().startsWith('/').max(1024) }).strict()
export const privateStateSchema = z.object({
  credentials: z.record(z.string().max(128), z.string().max(512 * 1024)).optional(),
  login: z.object({ attemptId: z.string().uuid(), startedAt: z.string().datetime(),
    receipt: operationReceiptSchema.optional(), privateFiles: privateFilesSchema.optional(),
    launched: z.boolean().optional(), collected: z.boolean().optional() }).strict().optional(),
  use: z.object({ invocationId: z.string().uuid(), startedAt: z.string().datetime(),
    /** Persist before credential delivery. Absence of an in-memory lock never authorizes another use. */
    phase: z.enum(['reserved', 'attached', 'aborting', 'collected']), privateFiles: privateFilesSchema.optional() }).strict().optional()
}).strict()
export type AccountPrivateState = z.infer<typeof privateStateSchema>
export function accountIdentity(actor: CodingActor, agent: string) {
  actorSchema.parse(actor); agentSchema.parse(agent)
  const bytes = createHash('sha256').update(JSON.stringify(['loopfactory-account-v1', actor.tenantId, actor.organizationId, actor.userId, agent])).digest().subarray(0,16)
  bytes[6] = (bytes[6]! & 15) | 80; bytes[8] = (bytes[8]! & 63) | 128
  const hex = bytes.toString('hex')
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`
}
export function accountAad(actor: CodingActor, agent: string, accountId = accountIdentity(actor, agent)) {
  actorSchema.parse(actor); agentSchema.parse(agent); accountIdSchema.parse(accountId)
  return JSON.stringify(['loopfactory-account-v1', actor.tenantId, actor.organizationId, actor.userId, agent, accountId])
}
