import { localAccountAdapter } from './local-contributions.js'
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { RuntimeCapabilityProvider, resolveStrategyMetadataTarget, StrategyBus,
  PLUGIN_METADATA_KEY, PLUGIN_VERSION_METADATA_KEY, ORGANIZATION_METADATA_KEY, GLOBAL_ORGANIZATION_SCOPE,
  BUILTIN_GLOBAL_SCOPE, SYSTEM_GLOBAL_SCOPE, resolveTenantGlobalScopeKey, type AgentInvocation, type StrategySource } from '@xpert-ai/plugin-sdk'
import { CODING_CONTRIBUTION, CodingIntegrationsCapability,
  type CodingActor, type CodingContribution, type CodingContributionPin, type CodingIntegrationsApi } from '../contracts.js'
import { actorSchema, descriptorSchema, handoffSchema, pinSchema, statusSchema } from './schemas.js'

type Registration = { type: string; strategy: CodingContribution; source: StrategySource }
/** Metadata/file adapters only: execution belongs to the host Runtime registry and Invocation. */
@Injectable()
@RuntimeCapabilityProvider(CodingIntegrationsCapability)
export class CodingIntegrations implements CodingIntegrationsApi, OnModuleDestroy {
  private readonly entries = new Map<string, Registration>()
  private readonly logger = new Logger(CodingIntegrations.name)
  private readonly subscription
  constructor(@Inject(StrategyBus) bus: StrategyBus) {
    // Subscribe before contributor hooks; their injected registrar establishes the DI dependency.
    this.subscription = bus.events$.subscribe(event => {
      if (event.strategyType && event.strategyType !== CODING_CONTRIBUTION) return
      if (event.type === 'REMOVE') this.remove(event.orgId, event.pluginName)
      else {
        try { this.upsert(event.entry.instance) }
        catch { this.logger.warn('coding_contribution_registration_rejected') }
      }
    })
  }
  onModuleDestroy() { this.subscription.unsubscribe(); this.entries.clear() }
  upsert(instance: unknown) {
    const target = resolveStrategyMetadataTarget(instance)
    if (!target || !Reflect.getMetadata(CODING_CONTRIBUTION, target)) return
    if (!isContribution(instance)) throw new Error('coding_contribution_invalid')
    const descriptor = descriptorSchema.parse(instance.descriptor)
    if (Reflect.getMetadata(CODING_CONTRIBUTION, target) !== descriptor.id) throw new Error('coding_contribution_id_mismatch')
    const pluginName: unknown = Reflect.getMetadata(PLUGIN_METADATA_KEY, target)
    const scope: unknown = Reflect.getMetadata(ORGANIZATION_METADATA_KEY, target)
    const version: unknown = Reflect.getMetadata(PLUGIN_VERSION_METADATA_KEY, target)
    const source: StrategySource = typeof pluginName === 'string' ? { kind: 'plugin', pluginName,
      scopeKey: typeof scope === 'string' ? scope : GLOBAL_ORGANIZATION_SCOPE,
      ...(typeof version === 'string' ? { pluginVersion: version } : {}) } :
      { kind: 'builtin', scopeKey: typeof scope === 'string' ? scope : BUILTIN_GLOBAL_SCOPE }
    this.register(descriptor.id, instance, source)
  }
  register(id: string, implementation: CodingContribution, source: StrategySource) {
    const descriptor = descriptorSchema.parse(implementation.descriptor)
    if (id !== descriptor.id) throw new Error('coding_contribution_id_mismatch')
    const key = JSON.stringify([source.scopeKey, id]), existing = this.entries.get(key)
    if (existing && existing.strategy !== implementation && (source.kind === 'builtin' || existing.source.kind !== source.kind ||
      (source.kind === 'plugin' && existing.source.kind === 'plugin' && existing.source.pluginName !== source.pluginName)))
      throw new Error('coding_contribution_conflict')
    this.entries.set(key, { type: id, strategy: implementation, source: { ...source } })
  }
  release(instance: unknown) {
    for (const [key, row] of this.entries) if (row.strategy === instance) this.entries.delete(key)
  }
  remove(scopeKey: string, pluginName: string) {
    for (const [key, row] of this.entries) if (row.source.scopeKey === scopeKey && row.source.kind === 'plugin' &&
      row.source.pluginName === pluginName) this.entries.delete(key)
  }
  listAllRegistrations() { return [...this.entries.values()] }
  private visible(actor: CodingActor) {
    const scopes = [actor.organizationId, resolveTenantGlobalScopeKey(actor.tenantId), SYSTEM_GLOBAL_SCOPE, BUILTIN_GLOBAL_SCOPE].filter(Boolean)
    const result = new Map<string, Registration>()
    for (const scope of scopes) for (const row of this.entries.values()) {
      if (row.source.scopeKey === scope && !result.has(row.type)) result.set(row.type, row)
    }
    return [...result.values()]
  }
  localAccounts(actor: CodingActor) {
    const adapters = new Map<string, NonNullable<ReturnType<typeof localAccountAdapter>>>()
    for (const entry of this.visible(actorSchema.parse(actor))) {
      const adapter = localAccountAdapter(entry.strategy)
      if (adapter) adapters.set(entry.type, adapter)
    }
    return adapters
  }
  async sources(actor: CodingActor) {
    actorSchema.parse(actor)
    return Promise.all(this.visible(actor).map(async ({ strategy }) => ({ descriptor: descriptorSchema.parse(strategy.descriptor),
      status: await this.status(strategy, actor) })))
  }
  private async status(strategy: CodingContribution, actor: CodingActor) {
    try { return statusSchema.parse(await strategy.status(actor)) }
    catch { return { state: 'unavailable' as const, reason: 'coding_source_unavailable' } }
  }
  pin(actor: CodingActor, target: AgentInvocation['request']['target']): CodingContributionPin {
    actorSchema.parse(actor)
    const matches = this.visible(actor).filter(({ strategy }) =>
      strategy.descriptor.runtime.provider === target.provider && strategy.descriptor.runtime.reference === target.reference)
    if (matches.length !== 1) throw new Error(matches.length ? 'coding_runtime_ambiguous' : 'coding_runtime_unsupported')
    const match = matches[0]!
    return pinSchema.parse({ id: match.type, contractVersion: 1, source: match.source })
  }
  readHandoff(actor: CodingActor, saved: CodingContributionPin, invocation: Readonly<AgentInvocation>) {
    actorSchema.parse(actor)
    const pin = pinSchema.parse(saved)
    const row = this.visible(actor).find(item => item.type === pin.id && sameSource(item.source, pin.source))
    if (!row) throw new Error('coding_extension_unavailable')
    const { runtime } = descriptorSchema.parse(row.strategy.descriptor)
    if (runtime.provider !== invocation.request.target.provider || runtime.reference !== invocation.request.target.reference ||
      invocation.scope.tenantId !== actor.tenantId || (invocation.scope.organizationId ?? null) !== actor.organizationId ||
      invocation.scope.userId !== actor.userId) throw new Error('coding_handoff_scope_mismatch')
    const handoff = handoffSchema.parse(row.strategy.handoff(invocation))
    if (handoff.invocationId !== invocation.id) throw new Error('coding_handoff_identity_mismatch')
    return handoff
  }
}
function sameSource(a: StrategySource, b: StrategySource) {
  return a.kind === b.kind && a.scopeKey === b.scopeKey &&
    (a.kind === 'builtin' || (b.kind === 'plugin' && a.pluginName === b.pluginName && a.pluginVersion === b.pluginVersion))
}
function isContribution(value: unknown): value is CodingContribution {
  return typeof value === 'object' && value !== null && 'descriptor' in value && descriptorSchema.safeParse(value.descriptor).success &&
    'status' in value && typeof value.status === 'function' && 'handoff' in value && typeof value.handoff === 'function'
}
