import { z } from 'zod/v3'
import type { CodingIntegrationsApi } from '@loopfactory/runtimes/contracts'
import type { RuntimeCapabilityKey } from '@xpert-ai/plugin-sdk'
import { pathSchema } from './contracts'

// Type-only dependency on the shared runtime module.
// The public capability ID is resolved by the host; no second executor or registry is installed here.
export const codingIntegrations: RuntimeCapabilityKey<CodingIntegrationsApi> = { id: 'loopfactory_runtimes.integrations' }
export const targetSchema = z.object({ bindingId: z.string().min(1), provider: z.string().min(1),
  reference: z.string().min(1), revision: z.string().min(1) }).strict()
export const runtimeBindingSchema = z.object({ version: z.literal(1), target: targetSchema,
  contribution: z.object({ id: z.string().min(1), contractVersion: z.literal(1), source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('builtin'), scopeKey: z.string().min(1) }).strict(),
    z.object({ kind: z.literal('plugin'), scopeKey: z.string().min(1), pluginName: z.string().min(1), pluginVersion: z.string().min(1) }).strict()
  ]) }).strict() }).strict()
export const evidenceSchema = z.object({ invocationId: z.string().uuid(), directory: pathSchema,
  decision: z.enum(['completed','blocked','needs_input']), summary: z.string().max(12000),
  artifacts: z.array(z.object({ path: pathSchema, sha256: z.string().regex(/^[a-f0-9]{64}$/),
    bytes: z.number().int().nonnegative().max(4*1024*1024) }).strict()).max(128)
}).strict().refine(value=>new Set(value.artifacts.map(file=>file.path)).size===value.artifacts.length)

/** Only persisted pre-extension dispatches retain their original Codex wire protocol. */
