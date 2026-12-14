import { z } from 'zod/v3'
export const actorSchema = z.object({ tenantId: z.string().uuid(), organizationId: z.string().uuid().nullable(), userId: z.string().uuid() }).strict()
const identifier = z.string().min(1).max(200).regex(/^[a-zA-Z0-9@._:/-]+$/)
const labelText = z.string().min(1).max(150)
export const descriptorSchema = z.object({
  id: identifier, contractVersion: z.literal(1), label: z.object({ en_US: labelText, zh_Hans: labelText, zh_Hant: labelText.optional() }).strict(),
  agent: identifier, sourceId: identifier, runtime: z.object({ provider: identifier, reference: identifier }).strict(),
  handoff: z.object({ schema: z.literal('loopfactory.files'), version: z.literal(1) }).strict()
}).strict()
export const statusSchema = z.object({ state: z.enum(['ready', 'signed_out', 'signing_in', 'reauthentication_required', 'unavailable']),
  identity: z.string().max(160).optional(), reason: identifier.optional(),
  management: z.object({ provider: identifier, viewKey: identifier, selectionId: identifier.optional() }).strict().optional()
}).strict()
export const pinSchema = z.object({ id: identifier, contractVersion: z.literal(1), source: z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('builtin'), scopeKey: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('plugin'), scopeKey: z.string().min(1), pluginName: identifier, pluginVersion: z.string().min(1) }).strict()
]) }).strict()
export const relativePath = z.string().min(1).max(1024).refine(value => !value.startsWith('/') && !value.includes('\\') &&
  !/[\x00-\x1f]/.test(value) && value.split('/').every(part => part !== '.' && part !== '..' && part !== ''), 'Expected a relative file path')
export const handoffSchema = z.object({ invocationId: z.string().uuid(), directory: relativePath,
  decision: z.enum(['completed', 'blocked', 'needs_input']), summary: z.string().max(16000),
  artifacts: z.array(z.object({ path: relativePath, sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().min(0).max(4 * 1024 * 1024) }).strict()).max(128)
}).strict().refine(value => new Set(value.artifacts.map(file => file.path)).size === value.artifacts.length, 'Duplicate artifact')
