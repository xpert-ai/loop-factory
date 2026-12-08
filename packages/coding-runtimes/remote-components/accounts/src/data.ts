import { z } from 'zod/v3'
import { descriptorSchema, statusSchema } from '../../../src/extensions/schemas'
const sourceSchema = z.object({ descriptor: descriptorSchema, status: statusSchema }).strict()
export const accountDataSchema = z.object({ items: z.array(sourceSchema), meta: z.object({
  page: z.number(), pageSize: z.number(), total: z.number(), selected: sourceSchema.nullable(), missingSelection: z.boolean(),
  localManagement: z.object({ encryptionReady: z.boolean(), nativeLoginReady: z.boolean() }).strict().nullable(),
  accounts: z.array(z.object({ id: z.string().uuid(), label: z.string(), state: z.string(), method: z.enum(['account','api_key']), isDefault: z.boolean(), inUse: z.boolean() }).strict()),
  defaultAccountId: z.string().uuid().nullable(), defaultRevision: z.number().nullable(), missingAccountSelection: z.boolean(),
  account: z.object({ id: z.string().uuid(), label: z.string(), isDefault: z.boolean(), inUse: z.boolean(), agent: z.string(), revision: z.number().nullable(), method: z.enum(['account','api_key']),
    state: z.string(), identity: z.string().nullable(), encryptionReady: z.boolean(), nativeLoginReady: z.boolean(),
    executionReady: z.boolean(), executionReason: z.string(), loginUnavailable: z.boolean().optional(),
    challenge: z.object({ url: z.literal('https://auth.openai.com/codex/device'), code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{5}$/),
      expiresAt: z.string().datetime() }).strict().nullable().optional() }).strict().nullable()
}).strict() }).strict()
export type AccountData = z.infer<typeof accountDataSchema>
