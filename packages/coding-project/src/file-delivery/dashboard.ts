import { Injectable } from '@nestjs/common'
import { In, IsNull } from 'typeorm'
import { z } from 'zod/v3'
import type { ProjectAccessActor, ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import type { ProjectPipelineAnalytics } from '@xpert-ai/contracts'
import { digest } from '../constants'
import { FileDeliveryStore, operationRoot } from './store'
import { candidateSchema, verificationSchema, outputsSchema, refs, storedDelivery, contextSchema, type Verification } from './contracts'
import type { FileDeliveryOperation } from './entities'

type Instance = Pick<ProjectPipelineAnalytics['byInstance'][number], 'id' | 'templateKey' | 'templateVersion'>
type Operation = Pick<FileDeliveryOperation, 'id' | 'caseId' | 'phase' | 'context' | 'outputs' | 'createdAt' | 'projectId'>
type Context = z.output<typeof contextSchema>
type Entry = { id: string; context: Context; hash: string }
type Checked = Entry & { digest: string }
type Verified = Checked & { verification: Verification; source: string }
export type PackageSample = {
  id: string
  started: string
  stage: number
  incomplete: boolean
  extraRounds: number
  zipRequested: boolean | null
  zipReady: boolean | null
  zipVerified: boolean | null
  receiptFileAt: string | null
}

// An operation that consumes evidence must identify the exact producer, sealed
// contents and round. Equal candidate bytes across rounds do not establish provenance.
function source<T extends Entry>(ctx: Context, port: 'candidate' | 'verification', producers: Map<string, T>) {
  const input = ctx.inputs[port]
  if (input?.kind !== 'evidence') return
  const ref = input.value
  const producer = ref.producerOperationId && producers.get(ref.producerOperationId)
  if (!producer || ref.objectKey !== `${producer.id}:${port}` || ref.resolverRef !== refs.evidence ||
    ref.schemaRef !== (port === 'candidate' ? refs.candidateSchema : refs.verificationSchema) ||
    ref.digest !== producer.hash || ref.version !== producer.hash ||
    producer.context.work.roundId !== ctx.work.roundId || producer.context.work.runId !== ctx.work.runId ||
    producer.context.work.inputDigest !== ctx.work.inputDigest) return
  return producer
}

@Injectable()
export class LocalPackageReport {
  constructor(private readonly store: FileDeliveryStore) {}

  // Only the host-authorized portfolio supplies the project and instance set.
  async read(actor: ProjectAccessActor, projects: { projectId: string; byInstance: Instance[] }[],
    window: { from: string; to: string }, version: string, verifyZip = false) {
    const eligible = new Map<string, string>()
    for (const { projectId, byInstance } of projects) for (const instance of byInstance)
      if (instance.templateKey === 'loopfactory.package-local' && instance.templateVersion === version)
        eligible.set(instance.id, projectId)
    if (!eligible.size) return { samples: [], missing: 0, tooLarge: false }
    const scope = { tenantId: actor.tenantId, organizationId: actor.organizationId ?? IsNull(),
      projectId: In([...new Set(eligible.values())]) }
    const cases = await this.store.cases.find({ where: { ...scope, instanceId: In([...eligible.keys()]) },
      select: { id: true, instanceId: true, projectId: true, createdAt: true } })
    const valid = cases.filter(c => c.instanceId && eligible.get(c.instanceId) === c.projectId)
    const unique = new Map<string, typeof valid[number] | null>()
    for (const row of valid) unique.set(row.instanceId!, unique.has(row.instanceId!) ? null : row)
    const rows = [...unique.values()].filter(row => row !== null)
    const missing = eligible.size - rows.length
    const cohort = rows.filter(row => row.createdAt >= new Date(window.from) && row.createdAt < new Date(window.to))
    if (!cohort.length || cohort.length > 200) return { samples: [], missing, tooLarge: cohort.length > 200 }
    const operations = await this.store.operations.find({
      where: { ...scope, caseId: In(cohort.map(c => c.id)), phase: In(['implementation', 'verify', 'deliver']) },
      select: { id: true, projectId: true, caseId: true, phase: true, createdAt: true, context: true, outputs: true },
      order: { createdAt: 'ASC', id: 'ASC' }
    })
    const grouped = new Map<string, Operation[]>()
    for (const op of operations) {
      const group = grouped.get(op.caseId) ?? []
      group.push(op)
      grouped.set(op.caseId, group)
    }
    const samples: PackageSample[] = []
    for (let i = 0; i < cohort.length; i += 4) {
      samples.push(...await Promise.all(cohort.slice(i, i + 4).map(row =>
        this.inspect({ actor, projectId: row.projectId }, row.instanceId!, row.createdAt, grouped.get(row.id) ?? [], verifyZip))))
    }
    return { samples, missing, tooLarge: false }
  }

  private async inspect(c: ProjectPipelineContext, id: string, start: Date, rows: Operation[], verifyZip: boolean): Promise<PackageSample> {
    const candidates = new Map<string, Checked>()
    const passes = new Map<string, Verified>()
    const rounds = new Set<string>()
    const sample: PackageSample = { id, started: start.toISOString(), stage: 0, incomplete: false,
      extraRounds: 0, zipRequested: null, zipReady: null, zipVerified: null, receiptFileAt: null }
    for (const phase of ['implementation', 'verify', 'deliver']) for (const row of rows) {
      if (row.phase !== phase) continue
      try {
        const ctx = contextSchema.parse(row.context)
        if (row.projectId !== c.projectId || ctx.projectId !== c.projectId || ctx.work.operationId !== row.id ||
          ctx.work.instanceId !== id || ctx.subjects[0].objectKey !== row.caseId ||
          ctx.actor.tenantId !== c.actor.tenantId || (ctx.actor.organizationId ?? null) !== (c.actor.organizationId ?? null))
          throw new Error('identity')
        rounds.add(ctx.work.roundId)
        const root = operationRoot(row.caseId, row.id)
        const output = async (port: string, schema: string) => {
          const ref = outputsSchema.parse(row.outputs)[port]
          if (ref?.schemaRef !== schema || ref.file.path !== `${root}/sealed/${port}.json` || ref.file.bytes > 1024 * 1024)
            throw new Error('invalid seal')
          return { value: await this.store.files.json(c, ref.file), hash: ref.file.sha256 }
        }
        if (phase === 'implementation') {
          if (!row.outputs) continue
          const { value, hash } = await output('candidate', refs.candidateSchema)
          const candidate = candidateSchema.parse(value)
          if (candidate.operationId !== row.id) throw new Error('candidate')
          if (candidate.decision !== 'completed') continue
          if (candidate.candidateDigest !== digest({ files: candidate.files, bundle: candidate.bundle })) throw new Error('digest')
          candidates.set(row.id, { id: row.id, context: ctx, hash, digest: candidate.candidateDigest })
          sample.stage = Math.max(sample.stage, 1)
          continue
        }
        const candidate = source(ctx, 'candidate', candidates)
        if (!candidate) throw new Error('candidate input')
        if (phase === 'verify') {
          if (!row.outputs) continue
          const { value, hash } = await output('verification', refs.verificationSchema)
          const verification = verificationSchema.parse(value)
          if (verification.operationId !== row.id || verification.candidateDigest !== candidate.digest) throw new Error('verification')
          if (verification.decision !== 'pass') continue
          passes.set(row.id, { id: row.id, context: ctx, hash, digest: candidate.digest, verification, source: candidate.id })
          sample.stage = Math.max(sample.stage, 2)
          continue
        }
        // The delivery node is prepared only on the "deliver" edge of the review policy.
        const pass = source(ctx, 'verification', passes)
        const review = ctx.inputs.review
        if (!pass || pass.source !== candidate.id || review?.kind !== 'evidence' ||
          review.value.schemaRef !== refs.findings || !review.value.producerOperationId) throw new Error('review')
        sample.stage = Math.max(sample.stage, 3)
        if (!row.outputs) continue
        const { value } = await output('delivery', refs.deliverySchema)
        const receipt = storedDelivery(value, root)
        if (receipt.operationId !== row.id || receipt.candidateDigest !== candidate.digest ||
          receipt.verification !== digest(pass.verification) || receipt.review !== review.value.digest) throw new Error('receipt')
        sample.stage = 4
        const format = ctx.parameters.deliveryFormat
        sample.zipRequested = format === 'files' ? false : format === 'zip' || format === 'zip_and_files' ? true : null
        sample.receiptFileAt = await this.store.files.receiptModifiedAt(c, root).catch(() => null)
        if (sample.zipRequested) {
          const zip = receipt.files.find(file => file.kind === 'archive' && file.path.endsWith('.zip') && file.bytes > 0)
          // The overview reads only manifests and directory metadata. Hash archive bytes on explicit demand.
          sample.zipReady = !!zip && await this.store.files.archivePresent(c, root, zip)
          if (!sample.zipReady) sample.incomplete = true
          if (verifyZip) {
            sample.zipVerified = false
            if (zip && sample.zipReady) {
              await this.store.files.verified(c, zip)
              sample.zipVerified = true
            }
          }
        }
        break
      } catch (error) {
        if (error && typeof error === 'object' && 'status' in error && (error.status === 403 || error.status === 401)) throw error
        sample.incomplete = true
      }
    }
    sample.extraRounds = Math.max(0, rounds.size - 1)
    return sample
  }
}
