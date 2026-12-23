import { isDeepStrictEqual } from 'node:util'
import { Injectable } from '@nestjs/common'
import { IsNull } from 'typeorm'
import { z } from 'zod/v3'
import { UserType, SecretTokenBindingType, projectPipelineKeySchema, projectPluginDeploymentReceiptSchema, projectPluginDeploymentRefs as host,
  type ProjectPipelineOperationReceipt } from '@xpert-ai/contracts'
import { RequestContext, ProjectPipelineRuntimeAdapterProvider as Adapter, ProjectPipelineEvidenceRuntimeCapability,
  ProjectAccessRuntimeCapability, type ProjectPipelineOperationContext as Context, type ProjectPipelinePolicyEvaluator } from '@xpert-ai/plugin-sdk'
import { canonical } from '../constants'
import { FileDeliveryStore, where } from '../file-delivery/store'
import { FileDeliveryStages } from '../file-delivery/stages'
import { FileDeliveryError, refs } from '../file-delivery/contracts'
import { pluginRefs as p } from './pipeline'
import { planSchema, freezePackage, options, publicationSchema, type Channel } from './candidate'
import { destinations, publish, routeChannel, UnconfirmedPublication } from './publication'

async function existingOutputs(store: FileDeliveryStore, c: Context) {
  const outputs = await store.collect(c)
  if (!outputs) throw new FileDeliveryError('plugin_receipt_missing')
  return outputs
}

@Injectable() @Adapter('schema', p.plan)
export class PluginPlanSchema {
  readonly kind = 'schema'; readonly ref = p.plan
  parse(value: unknown) { return planSchema.parse(value) }
}
@Injectable() @Adapter('schema', p.publication)
export class PluginPublicationSchema {
  readonly kind = 'schema'; readonly ref = p.publication
  parse(value: unknown) { return publicationSchema.parse(value) }
}

@Injectable() @Adapter('operation', p.freeze)
export class FreezePlugin {
  readonly kind = 'operation'; readonly ref = p.freeze
  constructor(private readonly store: FileDeliveryStore, private readonly stages: FileDeliveryStages) {}
  async execute(c: Context): Promise<ProjectPipelineOperationReceipt> {
    const row = await this.store.begin(c, 'plugin-freeze')
    if (row.outputs) return { status: 'succeeded', receiptKey: row.id, outputs: await existingOutputs(this.store, c) }
    const { candidate, decision } = await this.stages.reviewed(c)
    if (decision.status !== 'decided' || decision.outcome !== 'deliver')
      return { status: 'failed', receiptKey: row.id, code: 'plugin_review_required' }
    try {
      const frozen = await freezePackage(this.store, c, candidate)
      const plan = planSchema.parse({ ...frozen, ...await destinations(c, frozen.options.publishTo, frozen.request.packageName) })
      const outputs = await this.store.seal(c, {
        plan: { schemaRef: p.plan, value: plan }, request: { schemaRef: host.request, value: plan.request }
      })
      return { status: 'succeeded', receiptKey: row.id, outputs }
    } catch (error) {
      if (error instanceof FileDeliveryError) return { status: 'failed', receiptKey: row.id, code: error.code }
      if (error instanceof z.ZodError) return { status: 'failed', receiptKey: row.id, code: 'plugin_invalid_package_or_settings' }
      throw error
    }
  }
  inspect(c: Context) { return this.execute(c) }
}

async function readPlan(store: FileDeliveryStore, c: Context) {
  const input = c.inputs.plan
  if (input?.kind !== 'evidence' || input.value.schemaRef !== p.plan || input.value.resolverRef !== refs.evidence ||
      !input.value.producerOperationId) throw new FileDeliveryError('plugin_plan_required')
  const plan = planSchema.parse(await store.read(c, input.value))
  const row = await store.operation(c, plan.operationId)
  const w = row.context.work
  if (plan.operationId !== input.value.producerOperationId || row.phase !== 'plugin-freeze' ||
    w.instanceId !== c.work.instanceId || w.runId !== c.work.runId || w.roundId !== c.work.roundId ||
    w.inputDigest !== c.work.inputDigest || w.generation !== c.work.generation ||
    canonical(plan.options) !== canonical(options.parse(c.parameters)))
    throw new FileDeliveryError('plugin_plan_superseded')
  return { plan, row, reference: input.value }
}

@Injectable() @Adapter('policy', p.approval)
export class PluginApproval implements ProjectPipelinePolicyEvaluator {
  readonly kind = 'policy'; readonly ref = p.approval
  constructor(private readonly store: FileDeliveryStore) {}
  async evaluate() { return { status: 'blocked' as const, code: 'plugin_human_approval_required' } }
  decisionRecipientRoles(key: string) { return key === 'coding_project.project_managers' ? ['owner', 'manager'] as const : [] }
  async authorizeDecision(c: Context, input: Parameters<NonNullable<ProjectPipelinePolicyEvaluator['authorizeDecision']>>[1]) {
    const principal = RequestContext.currentApiPrincipal()
    if ((principal && !(principal.principalType === 'client_secret' &&
      principal.clientSecretBindingType === SecretTokenBindingType.USER_XPERT && principal.resourceScope?.kind === 'assistant')) ||
      RequestContext.currentUser()?.type === UserType.COMMUNICATION || RequestContext.currentUserId() !== c.actor.userId ||
      !['approve', 'rework'].includes(input.outcome)) return false
    const access = await this.store.capabilities.require(ProjectAccessRuntimeCapability).assertManage({ projectId: c.projectId, actor: c.actor })
    if (!access.canManage || access.archived || access.projectId !== c.projectId ||
      !this.decisionRecipientRoles(input.candidateSelectionKey).some(role => role === access.role)) return false
    const { plan } = await readPlan(this.store, c)
    if (input.outcome === 'rework') return true
    const installation = c.inputs.installation
    if (installation?.kind === 'evidence') {
      const receipt = projectPluginDeploymentReceiptSchema.parse(
        await this.store.capabilities.require(ProjectPipelineEvidenceRuntimeCapability).read(c, installation.value))
      return installation.value.schemaRef === host.receipt && installation.value.resolverRef === host.evidence &&
        canonical(receipt.request) === canonical(plan.request)
    }
    const request = c.inputs.request
    return request?.kind === 'evidence' && request.value.schemaRef === host.request &&
      request.value.producerOperationId === plan.operationId && canonical(await this.store.read(c, request.value)) === canonical(plan.request)
  }
}

class PluginRoute {
  readonly kind = 'policy'
  constructor(private readonly store: FileDeliveryStore, private readonly channel: 'host' | Channel) {}
  async evaluate(c: Context) {
    const { plan, reference } = await readPlan(this.store, c)
    const result = this.channel === 'host' ? (plan.options.hostMode === 'local' ? 'skip' : 'run')
      : await routeChannel(c, this.channel, plan)
    return result === 'run' || result === 'skip'
      ? { status: 'decided' as const, outcome: result, evidence: [reference] }
      : { status: 'blocked' as const, code: result }
  }
}
@Injectable() @Adapter('policy', p.host)
class HostRoute extends PluginRoute {
  readonly ref = p.host
  constructor(store: FileDeliveryStore) { super(store, 'host') }
}
@Injectable() @Adapter('policy', p.git)
class GitRoute extends PluginRoute {
  readonly ref = p.git
  constructor(store: FileDeliveryStore) { super(store, 'git') }
}
@Injectable() @Adapter('policy', p.npm)
class NpmRoute extends PluginRoute {
  readonly ref = p.npm
  constructor(store: FileDeliveryStore) { super(store, 'npm') }
}

const human = z.object({ kind: z.literal('human'), outcome: z.literal('approve'), policyRef: z.literal(p.approval),
  nodeInstanceId: z.string().uuid(), actorId: z.string().uuid(),
  roundId: z.string().uuid(), inputDigest: z.string(), generation: z.number(), evidence: z.array(z.unknown()) })
const recordedFailure = z.object({ outcome: z.object({
  status: z.enum(['failed', 'unknown']), code: projectPipelineKeySchema
}) })

// Only domain codes enter receipts. Provider messages can contain credentials or raw request bodies.
function publicationFailure(error: unknown, attempted: boolean): z.infer<typeof recordedFailure>['outcome'] {
  if (error instanceof FileDeliveryError) return { status: 'failed', code: error.code }
  if (!attempted) return { status: 'failed', code: 'plugin_publication_preparation_failed' }
  return { status: 'unknown', code: error instanceof UnconfirmedPublication
    ? error.code : 'plugin_check_publisher_receipt' }
}

class PublishPlugin {
  readonly kind = 'operation'
  constructor(private readonly store: FileDeliveryStore, private readonly channel: Channel) {}
  async execute(c: Context): Promise<ProjectPipelineOperationReceipt> {
    const { plan, reference, row: frozen } = await readPlan(this.store, c)
    const approval = c.inputs.approval
    if (approval?.kind !== 'evidence' || approval.value.schemaRef !== 'platform.human-decision@1' ||
      approval.value.resolverRef !== 'platform.pipeline-decision@1') throw new FileDeliveryError('plugin_approval_required')
    const decision = human.parse(await this.store.capabilities.require(ProjectPipelineEvidenceRuntimeCapability).read(c, approval.value))
    if (decision.roundId !== c.work.roundId || decision.generation !== c.work.generation ||
      decision.inputDigest !== c.work.inputDigest || !decision.evidence.some(ref => isDeepStrictEqual(ref, reference)))
      throw new FileDeliveryError('plugin_approval_mismatch')
    const row = await this.store.begin(c, 'plugin-' + this.channel)
    if (row.outputs || row.runtimeBinding) return this.inspect(c)
    const graph = await this.store.active(c, row)
    const current = (key: string) => graph.nodes.find(n => n.projection.nodeKey === key &&
      n.projection.state.lifecycle === 'completed' && n.projection.state.freshness === 'current')
    if (current(this.channel + '-approval')?.id !== decision.nodeInstanceId || !current('host-test') ||
      !current('freeze')?.projection.evidence.some(ref => isDeepStrictEqual(ref, reference)) ||
      !graph.nodes.some(n => n.id === c.work.nodeInstanceId && n.projection.nodeKey === this.channel))
      throw new FileDeliveryError('plugin_approval_mismatch')
    await this.store.checkReviewedInputs(frozen.context, graph)
    // Claim before checking mutable inputs. A competing worker must never turn an in-flight write into a failure.
    const identity = { ...where(c), id: row.id, phase: row.phase, outputs: IsNull() }
    const binding = { channel: this.channel, plan: plan.operationId, decision: approval.value.objectKey }
    const claim = await this.store.operations.update({ ...identity, runtimeBinding: IsNull() }, { runtimeBinding: binding })
    if (claim.affected !== 1) return this.inspect(c)
    let attempted = false
    const request: typeof fetch = (url, init) => {
      attempted = true
      return fetch(url, init)
    }
    let result: Awaited<ReturnType<typeof publish>>
    try {
      const allowed = await routeChannel(c, this.channel, plan)
      if (allowed !== 'run') throw new FileDeliveryError(allowed === 'skip' ? 'plugin_publication_unavailable' : allowed)
      const candidate = frozen.context.inputs.candidate
      if (candidate?.kind !== 'evidence') throw new FileDeliveryError('plugin_candidate_required')
      result = await publish(this.store, c, this.channel, plan, await this.store.read(c, candidate.value), request)
    } catch (error) {
      const outcome = publicationFailure(error, attempted)
      await this.store.operations.update(identity, { runtimeBinding: { ...binding, outcome } })
      return { ...outcome, receiptKey: row.id }
    }
    const outputs = await this.store.seal(c, { publication: { schemaRef: p.publication, value: publicationSchema.parse(result) } })
    return { status: 'succeeded', outputs, receiptKey: row.id }
  }
  async inspect(c: Context): Promise<ProjectPipelineOperationReceipt> {
    const row = await this.store.operation(c, c.work.operationId)
    // A lost response must never trigger another external write.
    if (!row.outputs) {
      const saved = recordedFailure.safeParse(row.runtimeBinding)
      if (saved.success) return { ...saved.data.outcome, receiptKey: row.id }
      return { status: 'unknown', code: 'plugin_check_publisher_receipt', receiptKey: row.id }
    }
    return { status: 'succeeded', outputs: await existingOutputs(this.store, c), receiptKey: row.id }
  }
}
@Injectable() @Adapter('operation', p.push)
export class PublishGit extends PublishPlugin {
  readonly ref = p.push
  constructor(store: FileDeliveryStore) { super(store, 'git') }
}
@Injectable() @Adapter('operation', p.publish)
export class PublishNpm extends PublishPlugin {
  readonly ref = p.publish
  constructor(store: FileDeliveryStore) { super(store, 'npm') }
}
export const pluginAdapters = [PluginPlanSchema, PluginPublicationSchema, FreezePlugin, PluginApproval, HostRoute, GitRoute,
  NpmRoute, PublishGit, PublishNpm]
