import { projectDelivery, resolveSource, selectSource } from './project-exports'
import type { AgentInvocationApi } from '@xpert-ai/plugin-sdk'
import { Injectable } from '@nestjs/common'
import { z } from 'zod/v3'
import { zodToJsonSchema } from 'zod-to-json-schema'
import type { ProjectPipelineAssistantContext, ProjectPipelineContext, ProjectPipelineOperationContext } from '@xpert-ai/plugin-sdk'
import { projectPipelineJsonSchema, type ProjectPipelineGraph, type ProjectPipelinePolicyReceipt } from '@xpert-ai/contracts'
import { FileDeliveryStore, operationRoot } from './store'
import { refs, candidateManifestSchema, candidateSchema, verificationSchema, deliverySchema,
  FileDeliveryError } from './contracts'
import { deliveryArtifacts } from './delivery-archive'
import { digest } from '../constants'

const reviewSchema = z.object({ reviewId: z.string().uuid(), headSha: z.string(), pass: z.literal('verify'),
  inputDigest: z.string(), summary: z.string(), findings: z.array(z.object({ priority: z.enum(['P0', 'P1', 'P2', 'P3']) }).passthrough()) }).passthrough()
type Phase = 'dispatch' | 'implementation' | 'verify' | 'deliver'

@Injectable()
export class FileDeliveryStages {
  constructor(private readonly store: FileDeliveryStore) {}
  async prepare(c: ProjectPipelineAssistantContext, phase: Phase) {
    const row = await this.store.begin(c, phase), root = operationRoot(row.caseId, row.id)
    const specification = (await this.store.current(c, c.subjects[0])).specification
    const implementation = phase === 'dispatch' || phase === 'implementation'
    const selected = implementation ? await selectSource(this.store, c.actor, row) : undefined
    const project = selected?.source ? projectDelivery(row) : undefined
    const contract = { operationId: row.id, caseId: row.caseId, specification, workingDirectory: `${root}/work`,
      ...(implementation && { handoff: project ? {
        pathBase: 'project-root', ...project,
        resultPath: project.delivery.paths[1], requiredEvidence: project.delivery.paths,
        resultFields: { operationId: row.id, decision: ['completed', 'blocked', 'needs_input'], summary: 'Non-empty text, up to 12000 characters' }
      } : {
        pathBase: 'invocation-handoff', delivery: { mode: 'files', paths: ['candidate.json'], reportPath: 'report.md' },
        resultPath: 'result.json', requiredEvidence: ['candidate.json'] } }),
      // JSON Schema uses $ref/$schema keys; the Pipeline value envelope reserves
      // those keys. Carry the complete schema as file text, without weakening it.
      manifestSchemaJson: JSON.stringify(zodToJsonSchema(candidateManifestSchema)),
      verificationSchemaJson: JSON.stringify(zodToJsonSchema(verificationSchema)),
      verificationFiles: { reportPath: `${root}/work/verification.json`, evidencePathBase: 'project-root',
        evidenceDirectory: `${root}/work/`, evidencePathExample: `${root}/work/checks/tests.txt`,
        maximumEvidenceBytes: 256 * 1024 },
      fileKinds: { source: 'Implementation, configuration, package metadata and documentation; package.json and README are source.',
        test: 'Tests included in the fixed review snapshot.', package: 'Only the final installable distribution archive, such as the original npm .tgz. Not individual files contained inside it.' },
      reviewBundleProtocol: { schemaRef: refs.reviewBundle,
        format: '{requestId: UUID, repository: string, title: string, baseSha: 40-hex Git commit, headSha: 40-hex Git commit, files: [{filename: relative path, status: string, patch: unified diff, additions: integer, deletions: integer}], sources: [{path: matching filename, base: UTF-8 text or null, head: UTF-8 text or null}], instructions: string}',
        constraints: 'Only these fields; unique changed-file paths, at most 200 files, each patch/source text <=500000 chars, total JSON <=5 MB. Include every candidate source/test file in files and sources; head bytes must match. For a new project use a real empty initial Git commit as base, then commit the implementation. Exclude generated package archives from the review snapshot but list them as package in candidate.json.' } }
    await this.store.files.putJson(c, `${root}/contract.json`, contract)
    const plugin = c.parameters.hostMode !== undefined && implementation
      ? 'This is Xpert plugin development. Include exactly one installable npm .tgz with a valid Xpert manifest, source, tests and an Assistant template for Middleware. Preserve package metadata including private. The host owns actual installation and publishing after human approval. '
      : ''
    const instruction = phase === 'dispatch' || phase === 'implementation'
      ? `Coordinate one implementation task through Project Tasks and an authorized file-handoff Runtime from the live catalog. Honor the requested provider and stop if unavailable. Read file_delivery_context for the exact specification and file contract. Delegate the authorized implementation, tests and packaging to the CLI; let it choose commands. The CLI must write ${root}/work/candidate.json and a Code Review local import bundle, with source head bytes matching the candidate files. Use real Git base/head commit references; the snapshot contains local evidence only. File and reviewBundle paths in candidate.json are relative to ${root}/work. The manifest operationId is ${row.id}. Use the exact runtime.bindingId from file_delivery_context when provided. Without a selected binding use only an authorized sandbox runtime with an invocation handoff. Stop on a conflict or an unavailable selection. ${project ? 'Give the CLI the exact contract.handoff.delivery and project-root-relative output paths. Copy candidate.json unchanged to the specified handoff directory, write report.md and result.json there. result.json must contain exactly operationId, decision and summary from contract.handoff.resultFields. Do not guess the invocation ID. A blocked result still needs the three files, with {} as the candidate placeholder. Do not use sandbox paths or an invocation directory.' : "Use contract.handoff.delivery for Project Task delivery unless the specification explicitly selects another report path. Never prefix delivery paths with the Project workingDirectory. Copy candidate.json unchanged to the Invocation handoff root. Write report.md (or the explicitly selected report) there and list candidate.json and any custom report in the root result.json evidence. This binds the candidate manifest to the actual CLI receipt."} Register the exact taskId and executionId using file_delivery_register_task, then finish this dispatch turn. Registration is not implementation success; the platform waits for the original Invocation. Do not duplicate tasks, substitute a runtime, push, publish or grant formal acceptance.`
      : phase === 'verify'
        ? `Independently verify the fixed candidate. Read the requirement and contract from file_delivery_context. Copy inputs to ${contract.workingDirectory} before running commands in NsJail. Preserve the frozen bytes. Focus on installation, applicable build and required behavior. Leave general code audits to the reviewers.
Capture actual results and exit codes during testing. Reuse those logs instead of rerunning checks for presentation. Reserve time for submission. Stop exploring as soon as you can report one of these decisions:
- pass only with evidence that all required checks succeeded.
- rework for a confirmed candidate defect. Include the failing check.
- needs_input when verification is blocked or evidence is inconclusive. Explain what is missing.
Write ${contract.verificationFiles.reportPath} using contract.verificationSchemaJson. Use the top-level operationId and candidate.candidateDigest from file_delivery_context, never a single package hash. Record checks, unresolved issues and bounded evidence references. Submit every decision with file_delivery_submit_verification. A summary alone does not complete verification.`
        : `Read file_delivery_context and the independent verification and final Code Review evidence. Deliver the already verified local package through file_delivery_export, choosing a truthful delivery summary. It copies the original package bytes and records their hashes; do not rebuild, install into the host, push, open a PR or publish. Report the saved receipt and remaining limitations. Agent verification is not platform formal acceptance.`
    return { prompt: `${plugin}${instruction}\nOperation ID: ${row.id}. Contract file: ${root}/contract.json.`, context: { fileDelivery: { operationId: row.id, phase } } }
  }
  async owned(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }, operationId: string, phase?: Phase) {
    const row = await this.store.operation(c, operationId), executor = row.context.executor
    if (!executor || executor.conversationId !== caller.conversationId || executor.xpertId !== caller.xpertId ||
      (executor.userId ?? row.context.actor.userId) !== c.actor.userId || (phase && row.phase !== phase))
      throw new FileDeliveryError('file_producer_mismatch')
    return row
  }
  async context(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }, id: string, api?: AgentInvocationApi) {
    const row = await this.owned(c, caller, id)
    const runtime = ['implementation', 'dispatch'].includes(row.phase) ? await resolveSource(this.store, c.actor, row, api) : undefined
    const current = await this.store.current(c, row.context.subjects[0])
    const contract = await this.store.files.read(c, `${operationRoot(row.caseId, row.id)}/contract.json`, 128 * 1024)
    const operation = { ...row.context, actor: c.actor }
    const candidate = row.context.inputs.candidate ? await this.candidate(operation) : null
    return { operationId: row.id, phase: row.phase, ...(runtime && { runtime }), specification: current.specification,
      requirement: (await this.store.files.verified(c, current.specification)).toString('utf8'),
      contract: projectPipelineJsonSchema.parse(JSON.parse(contract.buffer.toString('utf8'))), candidate,
      verification: row.context.inputs.verification ? await this.store.input(operation, 'verification') : null,
      review: row.context.inputs.review ? await this.store.input(operation, 'review') : null,
      submitted: Boolean(row.outputs) }
  }
  async candidate(c: ProjectPipelineOperationContext) {
    const candidate = candidateSchema.parse(await this.store.input(c, 'candidate'))
    await this.store.files.verifyCandidate(c, operationRoot(c.subjects[0].objectKey, candidate.operationId), candidate)
    return candidate
  }
  async submitVerification(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }, id: string) {
    const row = await this.owned(c, caller, id, 'verify')
    const operation = { ...row.context, actor: c.actor }
    if (row.outputs) return { submitted: true, outputs: await this.store.collect(operation) }
    await this.store.active(c, row)
    const candidate = await this.candidate(operation)
    const root = operationRoot(row.caseId, row.id), prefix = `${root}/work/`
    const file = await this.store.files.read(c, `${prefix}verification.json`, 256 * 1024)
    const report = verificationSchema.parse(JSON.parse(file.buffer.toString('utf8')))
    if (report.operationId !== row.id)
      throw new FileDeliveryError('file_verification_candidate_mismatch',
        'Report was not submitted. verification.json operationId must match the top-level operationId of the current verification in file_delivery_context. The candidate has its own implementation operationId.')
    if (report.candidateDigest !== candidate.candidateDigest)
      throw new FileDeliveryError('file_verification_candidate_mismatch',
        'Report was not submitted. verification.json candidateDigest must match candidate.candidateDigest from file_delivery_context. A package SHA-256 identifies only one file. Confirm the checks cover the same frozen candidate before correcting the report.')
    if (report.decision === 'pass' && !report.evidence.length)
      throw new FileDeliveryError('file_verification_evidence_required', 'A pass report requires evidence of checks actually performed.')
    if (new Set(report.evidence.map(ref => ref.path)).size !== report.evidence.length)
      throw new FileDeliveryError('file_verification_evidence_duplicate')
    const evidence = []
    for (const ref of report.evidence) {
      if (!ref.path.startsWith(prefix)) throw new FileDeliveryError('file_verification_evidence_scope',
        `Evidence path "${ref.path}" must be relative to the Project root and start with "${prefix}". Use the full path, for example "${prefix}checks/tests.txt", not a bare filename or an absolute /workspace path. Update verification.json; file permissions do not fix this path error.`)
      if (ref.bytes > 256 * 1024) throw new FileDeliveryError('file_verification_evidence_scope',
        `Evidence file "${ref.path}" declares ${ref.bytes} bytes; the limit is 262144 bytes (256 KiB) per file. Save bounded check output and update its actual size and SHA-256 in verification.json.`)
      evidence.push(await this.store.files.copy(c, ref, `${root}/sealed/checks/${ref.path.slice(prefix.length)}`))
    }
    return { submitted: true, outputs: await this.store.seal(operation, {
      verification: { schemaRef: refs.verificationSchema, value: { ...report, evidence } }
    }) }
  }
  async reviewed(c: ProjectPipelineOperationContext, graph?: ProjectPipelineGraph) {
    const candidate = await this.candidate(c)
    if (candidate.decision !== 'completed') throw new FileDeliveryError('file_candidate_not_ready')
    const verification = verificationSchema.parse(await this.store.input(c, 'verification'))
    const review = await this.store.input(c, 'review')
    const finalReview = reviewSchema.parse(review)
    if (!candidate.bundle) throw new FileDeliveryError('file_review_bundle_missing')
    const bundle = await this.store.files.reviewBundle(c, candidate.bundle)
    if (verification.candidateDigest !== candidate.candidateDigest || finalReview.headSha !== bundle.headSha ||
      finalReview.inputDigest !== c.work.inputDigest) throw new FileDeliveryError('file_verification_candidate_mismatch')
    await this.store.files.verifyChecks(c, operationRoot(c.subjects[0].objectKey, verification.operationId), verification)
    await this.store.checkReviewedInputs(c, graph)
    const priorities = z.array(z.enum(['P0', 'P1', 'P2', 'P3'])).min(1).max(4).parse(c.parameters.blockingPriorities)
    const evidence = Object.values(c.inputs).flatMap(input => input.kind === 'evidence' ? [input.value] : [])
    const decision: ProjectPipelinePolicyReceipt = verification.decision === 'needs_input'
      ? { status: 'blocked', code: 'file_verification_needs_input' }
      : { status: 'decided', outcome: verification.decision === 'pass' && !finalReview.findings.some(f => priorities.includes(f.priority))
        ? 'deliver' : 'rework', evidence }
    return { candidate, verification, review, decision }
  }
  async readiness(c: ProjectPipelineOperationContext) {
    return (await this.reviewed(c)).decision
  }
  async export(c: ProjectPipelineContext, caller: { conversationId?: string; xpertId?: string }, id: string, summary: string) {
    const row = await this.owned(c, caller, id, 'deliver'), operation = { ...row.context, actor: c.actor }
    if (row.outputs) return { delivered: true, outputs: await this.store.collect(operation) }
    const graph = await this.store.active(c, row)
    const { candidate, verification, review, decision } = await this.reviewed(operation, graph)
    if (decision.status !== 'decided' || decision.outcome !== 'deliver') throw new FileDeliveryError('file_delivery_not_ready')
    // Preserve the downstream reports as files alongside the package receipt.
    const verificationFile = await this.store.files.putJson(c, `${operationRoot(row.caseId, row.id)}/delivery/reports/verification.json`, verification)
    const reviewFile = await this.store.files.putJson(c, `${operationRoot(row.caseId, row.id)}/delivery/reports/code-review.json`, review)
    const prefix = `${operationRoot(row.caseId, candidate.operationId)}/candidate/files/`
    const files = [{ ...verificationFile, kind: 'report' as const }, { ...reviewFile, kind: 'report' as const }]
    const sourceFiles = []
    for (const file of candidate.files) {
      if (!file.path.startsWith(prefix)) throw new FileDeliveryError('file_candidate_path_mismatch')
      sourceFiles.push({ ...await this.store.files.copy(c, file,
        `${operationRoot(row.caseId, row.id)}/delivery/files/${file.path.slice(prefix.length)}`), kind: file.kind })
    }
    const receipt = deliverySchema.parse({ schemaVersion: 1, operationId: row.id, candidateDigest: candidate.candidateDigest,
      acceptance: 'agent-report-only', summary, files: await deliveryArtifacts(this.store.files, c,
        `${operationRoot(row.caseId, row.id)}/delivery/`, [...sourceFiles, ...files], row.context.parameters),
      verification: digest(verification), review: digest(review) })
    await this.store.files.verifyCandidate(c, operationRoot(row.caseId, candidate.operationId), candidate)
    await this.store.files.verifyChecks(c, operationRoot(row.caseId, verification.operationId), verification)
    return { delivered: true, receipt, outputs: await this.store.seal(operation, { delivery: { schemaRef: refs.deliverySchema, value: receipt } }) }
  }
}
