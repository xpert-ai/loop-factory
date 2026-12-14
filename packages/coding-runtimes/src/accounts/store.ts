import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, Repository } from 'typeorm'
import type { CodingActor } from '../contracts.js'
import { actorSchema } from '../extensions/schemas.js'
import { CodingAgentAccount, CodingAccountDefault } from './entity.js'
import { AccountCipher } from './cipher.js'
import { accountIdentity, accountAad, accountIdSchema, accountLabelSchema, agentSchema,
  privateStateSchema, type AccountPrivateState } from './state.js'

type AccountWrite = Pick<CodingAgentAccount, 'method' | 'status' | 'identity'>
/** Selection is separate from credential revisions; every private read remains scoped and account-bound. */
@Injectable()
export class CodingAccountStore {
  constructor(@InjectRepository(CodingAgentAccount) private readonly rows: Repository<CodingAgentAccount>,
    readonly cipher: AccountCipher) {}
  private scope(actor: CodingActor, agent: string) {
    actorSchema.parse(actor); agentSchema.parse(agent)
    return { tenantId: actor.tenantId, organizationId: actor.organizationId ?? IsNull(), userId: actor.userId, agent }
  }
  where(actor: CodingActor, agent: string, accountId = accountIdentity(actor, agent)) {
    return { ...this.scope(actor, agent), id: accountIdSchema.parse(accountId) }
  }
  async defaultSelection(actor: CodingActor, agent: string) {
    const id = accountIdentity(actor, agent)
    const preference = await this.rows.manager.getRepository(CodingAccountDefault).findOneBy(this.where(actor, agent, id))
    if (preference) return { accountId: preference.accountId, revision: preference.revision }
    return { accountId: null, revision: null }
  }
  async list(actor: CodingActor, agent: string) {
    return this.rows.find({ where: this.scope(actor, agent), order: { createdAt: 'ASC', id: 'ASC' } })
  }
  async create(actor: CodingActor, agent: string, accountId: string, label: string) {
    const where = this.where(actor, agent, accountId), name = accountLabelSchema.parse(label)
    const priorDefault = await this.defaultSelection(actor, agent)
    const protectedState = this.cipher.seal('{}', accountAad(actor, agent, accountId))
    await this.rows.manager.transaction(async manager => {
      const rows = manager.getRepository(CodingAgentAccount)
      await rows.createQueryBuilder().insert().values({ id: accountId, ...actor, agent, label: name,
        method: agent === 'claude' ? 'api_key' : 'account', status: 'signed_out', identity: null, activeInvocationId: null, protectedState, revision: 1 }).orIgnore().execute()
      const saved = await rows.findOneBy(where)
      if (!saved || saved.label !== name) throw new Error('coding_account_changed')
      await manager.getRepository(CodingAccountDefault).createQueryBuilder().insert().values({
        id: accountIdentity(actor, agent), ...actor, agent, accountId: priorDefault.accountId ?? accountId, revision: 1
      }).orIgnore().execute()
    })
    return this.read(actor, agent, accountId)
  }
  async setDefault(actor: CodingActor, agent: string, accountId: string, expectedAccountRevision: number,
    expectedDefaultRevision: number | null) {
    const where = this.where(actor, agent, accountId)
    await this.rows.manager.transaction(async manager => {
      const target = await manager.getRepository(CodingAgentAccount).findOneBy(where)
      if (!target || target.revision !== expectedAccountRevision) throw new Error('coding_account_changed')
      if (target.status !== 'ready') throw new Error('coding_account_login_required')
      const preferences = manager.getRepository(CodingAccountDefault), id = accountIdentity(actor, agent)
      if (expectedDefaultRevision === null) {
        try { await preferences.insert({ id, ...actor, agent, accountId, revision: 1 }) }
        catch { throw new Error('coding_account_changed') }
      } else {
        const changed = await preferences.update({ ...this.where(actor, agent, id), revision: expectedDefaultRevision },
          { accountId, revision: expectedDefaultRevision + 1 })
        if (changed.affected !== 1) throw new Error('coding_account_changed')
      }
    })
  }
  async rename(actor: CodingActor, agent: string, accountId: string, revision: number, label: string) {
    const updated = await this.rows.update({ ...this.where(actor, agent, accountId), revision },
      { label: accountLabelSchema.parse(label), revision: revision + 1 })
    if (updated.affected !== 1) throw new Error('coding_account_changed')
  }
  async read(actor: CodingActor, agent: string, accountId?: string) {
    const id = accountId ?? (await this.defaultSelection(actor, agent)).accountId
    return id ? this.rows.findOneBy(this.where(actor, agent, id)) : null
  }
  private decode(actor: CodingActor, agent: string, row: CodingAgentAccount | null) {
    if (!row) return null
    const state = row.protectedState ? privateStateSchema.parse(JSON.parse(this.cipher.open(row.protectedState,
      accountAad(actor, agent, row.id)))) : {}
    return { row, state }
  }
  async privateRead(actor: CodingActor, agent: string, accountId?: string) {
    const id = accountId ?? (await this.defaultSelection(actor, agent)).accountId
    if (!id) return null
    return this.decode(actor, agent, await this.rows.createQueryBuilder('account').addSelect('account.protectedState')
      .where(this.where(actor, agent, id)).getOne())
  }
  async forInvocation(actor: CodingActor, agent: string, invocationId: string) {
    accountIdSchema.parse(invocationId)
    const row = await this.rows.createQueryBuilder('account').addSelect('account.protectedState')
      .where({ ...this.scope(actor, agent), activeInvocationId: invocationId }).getOne()
    if (row) {
      const found = this.decode(actor, agent, row)!
      if (found.state.use?.invocationId !== invocationId) throw new Error('coding_account_process_mismatch')
      return found
    }
    return null
  }
  async write(actor: CodingActor, agent: string, expectedRevision: number | null, values: AccountWrite,
    state: AccountPrivateState, accountId = accountIdentity(actor, agent)) {
    const where = this.where(actor, agent, accountId)
    const account = { method: values.method, status: values.status, identity: values.identity }
    const protectedState = this.cipher.seal(JSON.stringify(privateStateSchema.parse(state)), accountAad(actor, agent, accountId))
    const activeInvocationId = state.use?.invocationId ?? null
    try {
      if (expectedRevision === null) {
        await this.rows.manager.transaction(async manager => {
          await manager.getRepository(CodingAgentAccount).insert({ id: accountId, ...actor, agent, ...account, protectedState, activeInvocationId, revision: 1 })
          await manager.getRepository(CodingAccountDefault).createQueryBuilder().insert().values({
            id: accountIdentity(actor, agent), ...actor, agent, accountId, revision: 1
          }).orIgnore().execute()
        })
      } else {
        const update = await this.rows.update({ ...where, revision: expectedRevision },
          { ...account, protectedState, activeInvocationId, revision: expectedRevision + 1 })
        if (update.affected !== 1) throw new Error('coding_account_changed')
      }
    } catch { throw new Error('coding_account_changed') }
    return this.read(actor, agent, accountId)
  }
}
