import { z } from 'zod/v3'
import { descriptorSchema, statusSchema } from '../../../src/extensions/schemas'
const sourceSchema = z.object({ descriptor: descriptorSchema, status: statusSchema }).strict()
const toolSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/), displayName: z.string().min(1).max(150), version: z.string(),
  iconDataUrl: z.string().max(43730).regex(/^data:image\/(?:svg\+xml|png);base64,[a-zA-Z0-9+/]+={0,2}$/).optional(),
  profileKnown: z.boolean(), nativeLoginSupported: z.boolean(), backgroundSupported: z.boolean(), sourceIds: z.array(z.string())
}).strict()
const methodSchema = z.object({ action: z.enum(['start_login','configure_key']), enabled: z.boolean() }).strict()
export const accountDataSchema = z.object({ items: z.array(sourceSchema), meta: z.object({
  tools: z.array(toolSchema), selectedTool: toolSchema.nullable(),
  page: z.number(), pageSize: z.number(), total: z.number(), selected: sourceSchema.nullable(), missingSelection: z.boolean(),
  localManagement: z.object({
    methods: z.array(methodSchema), disabled: z.boolean(),
    allowedActions: z.array(z.enum(['create_account','set_default','rename_account','start_login','cancel_login','configure_key','sign_out'])),
    encryptionReady: z.boolean(), nativeLoginReady: z.boolean() }).strict().nullable(),
  accounts: z.array(z.object({ id: z.string().uuid(), label: z.string(), state: z.string(), method: z.enum(['account','api_key']), isDefault: z.boolean(), inUse: z.boolean() }).strict()),
  defaultAccountId: z.string().uuid().nullable(), defaultRevision: z.number().nullable(), missingAccountSelection: z.boolean(),
  account: z.object({ id: z.string().uuid(), label: z.string(), isDefault: z.boolean(), inUse: z.boolean(), agent: z.string(), revision: z.number().nullable(), method: z.enum(['account','api_key']),
    state: z.string(), identity: z.string().nullable(), encryptionReady: z.boolean(), nativeLoginReady: z.boolean(),
    executionReady: z.boolean(), executionReason: z.string(), loginUnavailable: z.boolean().optional(),
    challenge: z.object({ url: z.literal('https://auth.openai.com/codex/device'), code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{5}$/),
      expiresAt: z.string().datetime() }).strict().nullable().optional() }).strict().nullable()
}).strict() }).strict()
export type AccountData = z.infer<typeof accountDataSchema>
