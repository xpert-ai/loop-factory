import { Inject } from '@nestjs/common'
import { STRATEGY_META_KEY } from '@xpert-ai/plugin-sdk'
import { CODING_CONTRIBUTION, CODING_CONTRIBUTIONS } from '../contracts.js'

interface Registrar { upsert(instance: unknown): void; release(instance: unknown): void }
const registration = Symbol('codingContributionRegistration')
interface Lifecycle {
  [registration]: Registrar
  onModuleInit?(): void | Promise<void>
  onModuleDestroy?(): void | Promise<void>
}

/** Registers through public Nest lifecycle and StrategyBus, without importing host DiscoveryModule. */
export function CodingContributionProvider(id: string): ClassDecorator {
  return target => {
    Reflect.defineMetadata(CODING_CONTRIBUTION, id, target)
    Reflect.defineMetadata(STRATEGY_META_KEY, CODING_CONTRIBUTION, target)
    const prototype: Lifecycle = target.prototype
    Inject(CODING_CONTRIBUTIONS)(prototype, registration)
    const initialize = prototype.onModuleInit, destroy = prototype.onModuleDestroy
    prototype.onModuleInit = async function () {
      await initialize?.call(this)
      this[registration].upsert(this)
    }
    prototype.onModuleDestroy = async function () {
      try { await destroy?.call(this) } finally { this[registration].release(this) }
    }
  }
}
