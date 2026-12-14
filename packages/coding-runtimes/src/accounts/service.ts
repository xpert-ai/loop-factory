import { Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { CodingActor, CodingSourceStatus } from '../contracts.js'
import { CodingAccountStore } from './store.js'
import { agentSchema, type AccountPrivateState } from './state.js'

/** Account authority is derived from trusted caller scope, never from a View payload or task prompt. */
@Injectable()
export class CodingAgentAccountService {
  constructor(private readonly store: CodingAccountStore) {}
  async status(actor: CodingActor, agent: string): Promise<CodingSourceStatus> {
    const row = await this.store.read(actor, agentSchema.parse(agent))
    if (!this.store.cipher.configured()) return { state: 'unavailable', reason: 'coding_account_key_unavailable' }
    if (!row) return { state: 'signed_out' }
    return { state: row.status === 'stopping' ? 'unavailable' : row.status,
      ...(row.status === 'stopping' ? { reason: 'coding_account_stopping' } : {}), ...(row.identity ? { identity: row.identity } : {}) }
  }
  async beginLogin(actor: CodingActor, agent: string, expectedRevision: number | null, accountId?: string) {
    const found = await this.store.privateRead(actor, agent, accountId)
    if ((found?.row.revision ?? null) !== expectedRevision && found?.row.status !== 'signing_in') throw new Error('coding_account_changed')
    if (found?.state.login && found.row.status === 'signing_in') return found.state.login
    if (found?.state.use || found?.state.login) throw new Error('coding_account_in_use')
    if (found?.row.status === 'ready') throw new Error('coding_account_already_ready')
    const login = { attemptId: randomUUID(), startedAt: new Date().toISOString() }
    await this.store.write(actor, agent, expectedRevision, { method: 'account', status: 'signing_in', identity: null }, { login }, accountId ?? found?.row.id)
    return login
  }
  async completeLogin(actor: CodingActor, agent: string, attemptId: string, credentials: Record<string, string>,
    identity: string | null, retainReceipt = false, accountId?: string) {
    const found = await this.store.privateRead(actor, agent, accountId)
    if (!found || found.row.status !== 'signing_in' || found.state.login?.attemptId !== attemptId) throw new Error('coding_login_superseded')
    if (!Object.keys(credentials).length) throw new Error('coding_login_credentials_missing')
    await this.store.write(actor, agent, found.row.revision, { method: 'account', status: 'ready', identity },
      { credentials, ...(retainReceipt ? { login: { ...found.state.login, collected: true } } : {}) }, found.row.id)
  }
  async configureKey(actor: CodingActor, agent: string, expectedRevision: number | null, apiKey: string, accountId?: string) {
    if (!apiKey.trim() || apiKey.length > 16384 || /[\r\n\0]/.test(apiKey)) throw new Error('coding_account_key_invalid')
    const found = await this.store.privateRead(actor, agent, accountId)
    if (found?.state.use || found?.state.login) throw new Error('coding_account_in_use')
    if ((found?.row.revision ?? null) !== expectedRevision) throw new Error('coding_account_changed')
    await this.store.write(actor, agent, expectedRevision, { method: 'api_key', status: 'ready', identity: null },
      { credentials: { apiKey } }, accountId ?? found?.row.id)
  }
  async reserve(actor: CodingActor, agent: string, invocationId: string) {
    // Resume the durable pin before consulting the default. Never move a running invocation to another account.
    const prior = await this.store.forInvocation(actor, agent, invocationId)
    const found = prior ?? await this.store.privateRead(actor, agent)
    if (!found || found.row.status !== 'ready' || !found.state.credentials) throw new Error('coding_account_login_required')
    if (found.state.login) throw new Error('coding_account_in_use')
    if (found.state.use) {
      if (found.state.use.invocationId !== invocationId) throw new Error('coding_account_busy')
      return { accountId: found.row.id, revision: found.row.revision, state: found.state }
    }
    const state: AccountPrivateState = { ...found.state, use: { invocationId, phase: 'reserved', startedAt: new Date().toISOString() } }
    await this.store.write(actor, agent, found.row.revision, found.row, state, found.row.id)
    return { accountId: found.row.id, revision: found.row.revision + 1, state }
  }
  async release(actor: CodingActor, agent: string, invocationId: string, expectedRevision: number,
    credentials: Record<string, string>, terminated: boolean) {
    if (!terminated) throw new Error('coding_account_process_unsettled')
    const found = await this.store.forInvocation(actor, agent, invocationId)
    if (!found || found.row.revision !== expectedRevision) throw new Error('coding_account_changed')
    if (!Object.keys(credentials).length) throw new Error('coding_account_refresh_missing')
    await this.store.write(actor, agent, expectedRevision, found.row, { credentials }, found.row.id)
  }
  async signOut(actor: CodingActor, agent: string, expectedRevision: number, accountId?: string) {
    const found = await this.store.privateRead(actor, agent, accountId)
    if (!found || found.row.revision !== expectedRevision) throw new Error('coding_account_changed')
    if (found.state.login) throw new Error('coding_account_in_use')
    if (found.state.use) {
      await this.store.write(actor, agent, expectedRevision, { ...found.row, status: 'stopping' }, found.state, found.row.id)
      return
    }
    await this.store.write(actor, agent, expectedRevision, { method: found.row.method, status: 'signed_out', identity: null }, {}, found.row.id)
  }
}
