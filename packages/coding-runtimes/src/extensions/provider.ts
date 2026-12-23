import type { AgentInvocation } from '@xpert-ai/plugin-sdk'
import type { CodingContribution, CodingFileHandoff } from '../contracts.js'
import { Inject, Optional } from '@nestjs/common'
import { STRATEGY_META_KEY } from '@xpert-ai/plugin-sdk'
import { CODING_CONTRIBUTION, CODING_CONTRIBUTIONS } from '../contracts.js'

// Opt-in metadata for adapters which need immutable project exports in addition to the Invocation.
export const PROJECT_EXPORT_SOURCE = 'loopfactory_runtimes.project_export_source'
export interface VerifiedProjectExport {
  directory: string
  operationId: string
  result: unknown
  artifacts: CodingFileHandoff['artifacts']
}
export interface ProjectFileContribution extends CodingContribution {
  handoff(invocation: Readonly<AgentInvocation>, verified?: VerifiedProjectExport): CodingFileHandoff
}
export type { CodingIntegrations } from './catalog.js'

interface Registrar { upsert(instance: unknown): void; release(instance: unknown): void }
const registration = Symbol('codingContributionRegistration')
interface Lifecycle {
  [registration]?: Registrar
  onModuleInit?(): void | Promise<void>
  onModuleDestroy?(): void | Promise<void>
}

/** Registers through public Nest lifecycle and StrategyBus, without importing host DiscoveryModule. */
export function CodingContributionProvider(id: string, projectExportSource?: string): ClassDecorator {
  return target => {
    if (projectExportSource) Reflect.defineMetadata(PROJECT_EXPORT_SOURCE, projectExportSource, target)
    Reflect.defineMetadata(CODING_CONTRIBUTION, id, target)
    Reflect.defineMetadata(STRATEGY_META_KEY, CODING_CONTRIBUTION, target)
    const prototype: Lifecycle = target.prototype
    Inject(CODING_CONTRIBUTIONS)(prototype, registration)
    // A separately installed adapter may outlive LoopFactory. In that case it remains inert.
    if (projectExportSource) Optional()(prototype, registration)
    const initialize = prototype.onModuleInit, destroy = prototype.onModuleDestroy
    prototype.onModuleInit = async function () {
      await initialize?.call(this)
      this[registration]?.upsert(this)
    }
    prototype.onModuleDestroy = async function () {
      try { await destroy?.call(this) } finally { this[registration]?.release(this) }
    }
  }
}
