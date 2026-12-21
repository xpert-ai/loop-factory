import { z } from 'zod/v3'
import { projectPipelineJsonSchema } from '@xpert-ai/contracts'
import { storedContextSchema, hashSchema } from '../schemas'

export const PACKAGE_FILES = 'loopfactory-package-files'
export const FILE_DELIVERY = 'loopfactory-file-delivery'
export const FILE_FEATURE = 'coding_project.file_delivery'
export const PREVIOUS_TEMPLATE = 'loopfactory.package-local@1.0.0'
export const TEMPLATE = 'loopfactory.package-local@1.1.0'
export const refs = {
  subject: 'coding_project.file-requirement@1', subjectSchema: 'coding_project.file-requirement-schema@1',
  evidence: 'coding_project.file-evidence@1', dispatchSchema: 'coding_project.file-dispatch@1',
  candidateSchema: 'coding_project.file-candidate@1', verificationSchema: 'coding_project.file-verification@1',
  deliverySchema: 'coding_project.file-delivery@1', dispatch: 'coding_project.file-dispatch@1',
  implementationOperation: 'coding_project.file-implement@1',
  implementationSubscription: 'coding_project.file-implementation@1', verify: 'coding_project.file-verify@1',
  snapshot: 'coding_project.file-review-input@1',
  deliver: 'coding_project.file-export@1', readiness: 'coding_project.file-readiness@1',
  implementationOutcome: 'coding_project.file-implementation-outcome@1',
  reviewBundle: 'code-review.local-bundle@1', findings: 'code-review.findings@1',
  correctness: 'code-review.local-correctness@1', security: 'code-review.local-security@1',
  reviewVerify: 'code-review.local-verify@1'
} as const
export const pathSchema = z.string().min(1).max(1000).refine(value => !value.startsWith('/') &&
  !value.includes('\\') && !/[\x00-\x1f\x7f]/.test(value) &&
  !value.split('/').some(part => !part || part === '.' || part === '..' || part === '.git'), 'Safe project-relative path required')
export const fileRefSchema = z.object({ path: pathSchema, sha256: hashSchema, bytes: z.number().int().nonnegative().max(24 * 1024 * 1024) }).strict()
export type FileRef = z.output<typeof fileRefSchema>
export const contextSchema = storedContextSchema.extend({
  parameters: z.record(projectPipelineJsonSchema), executor: storedContextSchema.shape.executor.optional()
}).strip()
export const outputsSchema = z.record(z.object({ schemaRef: z.string(), file: fileRefSchema }).strict())
export const runtimeScopeSchema = z.object({ tenantId: z.string().uuid(), organizationId: z.string().uuid(),
  userId: z.string().uuid(), projectId: z.string().uuid(), workspaceId: z.string().uuid(),
  xpertId: z.string().uuid(), conversationId: z.string().uuid(), executionId: z.string().uuid(), agentKey: z.string().min(1) }).strict()
export const dispatchSchema = z.object({ schemaVersion: z.literal(1), operationId: z.string().uuid(),
  taskId: z.string().uuid(), executionId: z.string().uuid(), invocationId: z.string().uuid(),
  summary: z.string().max(1000) }).strict()
export const candidateManifestSchema = z.object({ schemaVersion: z.literal(1), operationId: z.string().uuid(),
  summary: z.string().min(1).max(8000), files: z.array(fileRefSchema.extend({
    kind: z.enum(['source', 'test', 'package']).describe('source: implementation, configuration, package metadata and documentation (including package.json and README); test: test files; package: only the final installable distribution archive. Every source/test file must have byte-identical head text in the review bundle. Do not label package.json or README as package.')
  })).min(1).max(200), reviewBundle: fileRefSchema }).strict()
export type CandidateManifest = z.output<typeof candidateManifestSchema>
export const candidateSchema = z.object({ schemaVersion: z.literal(1), operationId: z.string().uuid(),
  invocationId: z.string().uuid(), decision: z.enum(['completed', 'blocked', 'needs_input']),
  summary: z.string().max(12000), report: fileRefSchema,
  files: z.array(candidateManifestSchema.shape.files.element).max(200), bundle: fileRefSchema.nullable(), candidateDigest: hashSchema }).strict()
export type Candidate = z.output<typeof candidateSchema>
export const verificationSchema = z.object({ schemaVersion: z.literal(1), operationId: z.string().uuid(),
  candidateDigest: hashSchema, decision: z.enum(['pass', 'rework', 'needs_input']),
  summary: z.string().min(1).max(12000), markdown: z.string().min(1).max(32000),
  evidence: z.array(fileRefSchema.extend({
    path: pathSchema.describe('Project-root-relative path inside this verification operation workingDirectory. Include the full .loopfactory/cases/.../operations/.../work/ prefix; not a bare filename, working-directory-relative path, or /workspace absolute path.'),
    bytes: fileRefSchema.shape.bytes.describe('Actual evidence file size, at most 262144 bytes (256 KiB).')
  })).max(32) }).strict()
export type Verification = z.output<typeof verificationSchema>
export const deliverySchema = z.object({ schemaVersion: z.literal(1), operationId: z.string().uuid(),
  candidateDigest: hashSchema, acceptance: z.literal('agent-report-only'), summary: z.string().min(1).max(12000),
  files: z.array(fileRefSchema.extend({ kind: z.enum(['source', 'test', 'package', 'report', 'archive']) })).min(1).max(232), verification: hashSchema, review: hashSchema }).strict()
// Early v1 receipts listed packages only. Keep their original evidence bytes and digest.
const packageReceipt = deliverySchema.extend({ files: z.array(fileRefSchema).min(1).max(32) })
  .transform(receipt => ({ ...receipt, files: receipt.files.map(file => ({ ...file, kind: 'package' as const })) }))
export function storedDelivery(value: unknown, root: string) {
  const parsed = deliverySchema.safeParse(value)
  const receipt = parsed.success ? parsed.data : packageReceipt.parse(value)
  if (receipt.files.some(file => !file.path.startsWith(`${root}/delivery/`)))
    throw new FileDeliveryError('file_evidence_invalid')
  return receipt
}
// File-backed code is bounded by the local Git import format. Only the reference
// travels in Pipeline parameters. Code Review validates the complete import on read.
const sourceText = z.string().max(500_000)
export const MAX_REVIEW_BYTES = 5_000_000
export const bundleSourcesSchema = z.object({
  requestId: z.string().uuid(), repository: z.string().min(1).max(200), title: z.string().min(1).max(300),
  instructions: z.string().max(6000).optional(),
  baseSha: z.string().regex(/^[a-f0-9]{40}$/), headSha: z.string().regex(/^[a-f0-9]{40}$/),
  sources: z.array(z.object({ path: pathSchema, base: sourceText.nullable(), head: sourceText.nullable() }).strict()).max(200),
  files: z.array(z.object({ filename: pathSchema, previous_filename: pathSchema.optional(), status: z.string().max(16384),
    additions: z.number().int().nonnegative(), deletions: z.number().int().nonnegative(),
    patch: sourceText.optional() }).strict()).min(1).max(200)
}).strict()
export class FileDeliveryError extends Error {
  constructor(readonly code: string, message = code) { super(message); this.name = 'FileDeliveryError' }
}
