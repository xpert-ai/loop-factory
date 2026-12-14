// Public, side-effect-free plugin contract. No server module, entity or executor is imported here.
import type { AgentInvocation, RuntimeCapabilityKey, StrategySource } from '@xpert-ai/plugin-sdk'

export const CODING_CONTRIBUTION = 'loopfactory_runtimes.coding_contribution'
/** Public Nest injection token for trusted contribution lifecycle registration. */
export const CODING_CONTRIBUTIONS = 'loopfactory_runtimes.contributions'
export const NAMESPACE = 'loopfactory_runtimes'
export type CodingActor = { tenantId: string; organizationId: string | null; userId: string }
export type CodingLabel = { en_US: string; zh_Hans: string; zh_Hant?: string }
export type CodingReadiness = 'ready' | 'signed_out' | 'signing_in' | 'reauthentication_required' | 'unavailable'
/** viewKey is the public, host-namespaced View key accepted by workbench.navigation.open. */
export type CodingManagementEntry = { provider: string; viewKey: string; selectionId?: string }
export interface CodingSourceStatus {
  state: CodingReadiness
  identity?: string
  reason?: string
  management?: CodingManagementEntry
}
export interface CodingContributionDescriptor {
  id: string
  contractVersion: 1
  label: CodingLabel
  agent: string
  sourceId: string
  runtime: { provider: string; reference: string }
  handoff: { schema: 'loopfactory.files'; version: 1 }
}
export interface CodingContributionPin {
  id: string
  contractVersion: 1
  source: StrategySource
}
export interface CodingFileHandoff {
  invocationId: string
  /** Authorized Project Files relative root, supplied by the adapter, never a host path. */
  directory: string
  decision: 'completed' | 'blocked' | 'needs_input'
  summary: string
  artifacts: Array<{ path: string; sha256: string; bytes: number }>
}
export interface CodingContribution {
  readonly descriptor: CodingContributionDescriptor
  status(actor: CodingActor): Promise<CodingSourceStatus>
  /** Normalize provider evidence only; the caller still verifies scope and file digests. */
  handoff(invocation: Readonly<AgentInvocation>): CodingFileHandoff
}
export interface CodingIntegrationsApi {
  sources(actor: CodingActor): Promise<Array<{ descriptor: CodingContributionDescriptor; status: CodingSourceStatus }>>
  pin(actor: CodingActor, target: AgentInvocation['request']['target']): CodingContributionPin
  readHandoff(actor: CodingActor, pin: CodingContributionPin, invocation: Readonly<AgentInvocation>): CodingFileHandoff
}
export const CodingIntegrationsCapability: RuntimeCapabilityKey<CodingIntegrationsApi> = Object.freeze({
  id: 'loopfactory_runtimes.integrations'
})
