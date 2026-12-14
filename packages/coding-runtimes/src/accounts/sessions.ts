import { Inject, Injectable } from '@nestjs/common'
import { PluginSandboxOperationsCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type RuntimeCapabilityRegistry, type AgentSandboxProcess, type AgentSandboxReceipt, type SandboxPrivateFilesHandle } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import type { CodingActor } from '../contracts.js'
import { CONFIG, loginScript, proxyEnvironment, type Config } from '../config.js'
import { CodingAccountStore } from './store.js'
import { CodingAgentAccountService } from './service.js'
import { accountIdentity, type AccountPrivateState, type LocalAgent } from './state.js'

const LOGIN_AGENT = 'codex'
const AUTH_FILE = 'codex/auth.json'
const LOGIN_MS = 15 * 60 * 1000
const authSchema = z.object({ tokens: z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) }).passthrough() }).passthrough()
type Login = NonNullable<AccountPrivateState['login']>
export type DeviceChallenge = { url: string; code: string; expiresAt: string }

function checkAttachment(receipt: AgentSandboxReceipt, handle?: SandboxPrivateFilesHandle) {
  if (handle && (handle.processId !== receipt.processId || handle.environmentId !== receipt.environmentId))
    throw new Error('coding_account_process_mismatch')
}

function credentials(buffer: Uint8Array) {
  try {
    if (!buffer.byteLength || buffer.byteLength > 512 * 1024) throw new Error()
    const text = Buffer.from(buffer).toString('utf8')
    authSchema.parse(JSON.parse(text))
    return { codexAuthJson: text }
  } catch { throw new Error('coding_account_credentials_invalid') }
}

@Injectable()
export class CodingAccountSessions {
  constructor(private readonly store: CodingAccountStore, private readonly accounts: CodingAgentAccountService,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry,
    @Inject(CONFIG) private readonly readConfig: () => Promise<Config>) {}

  async ready(actor: CodingActor, agent: LocalAgent = LOGIN_AGENT) {
    const config = await this.readConfig()
    return !!actor.organizationId && this.store.cipher.configured() && config.enabled &&
      (agent === LOGIN_AGENT ? this.capabilities.has(PluginSandboxOperationsCapability) : config.claudeEnabled)
  }
  private operations(actor: CodingActor) {
    if (!actor.organizationId) throw new Error('coding_account_organization_required')
    return this.capabilities.require(PluginSandboxOperationsCapability).createScopedApi({ ...actor,
      organizationId: actor.organizationId, pluginName: '@xpert-ai/plugin-loopfactory' })
  }
  private async updateLogin(actor: CodingActor, accountId: string | undefined, attemptId: string, update: Partial<Login>) {
    const found = await this.store.privateRead(actor, LOGIN_AGENT, accountId)
    if (!found || found.row.status !== 'signing_in' || found.state.login?.attemptId !== attemptId) throw new Error('coding_login_superseded')
    await this.store.write(actor, LOGIN_AGENT, found.row.revision, found.row, { ...found.state, login: { ...found.state.login, ...update } }, found.row.id)
  }
  async startLogin(actor: CodingActor, expectedRevision: number | null, accountId?: string) {
    if (!(await this.ready(actor))) throw new Error('coding_private_process_unavailable')
    accountId ??= (await this.store.defaultSelection(actor, LOGIN_AGENT)).accountId ?? accountIdentity(actor, LOGIN_AGENT)
    const config = await this.readConfig(), api = this.operations(actor)
    let login: Login = await this.accounts.beginLogin(actor, LOGIN_AGENT, expectedRevision, accountId)
    if (!login.receipt) {
      const receipt = await api.prepare({ operationId: login.attemptId, provider: config.sandboxProvider })
      await this.updateLogin(actor, accountId, login.attemptId, { receipt }); login = { ...login, receipt }
    }
    if (!login.privateFiles) {
      const privateFiles = await api.preparePrivateFiles(login.receipt!)
      await this.updateLogin(actor, accountId, login.attemptId, { privateFiles }); login = { ...login, privateFiles }
    }
    if (!login.launched) await api.start(login.receipt!, {
      command: '/bin/bash', args: ['-lc', loginScript, 'loopfactory-login', config.executable, login.privateFiles!.directory],
      timeoutMs: LOGIN_MS, environment: proxyEnvironment(config), privateFiles: login.privateFiles!
    }, () => this.updateLogin(actor, accountId, login.attemptId, { launched: true }))
  }

  /** Passive login observation may collect a completed CLI's credentials; it never launches. */
  async observeLogin(actor: CodingActor, accountId?: string): Promise<DeviceChallenge | null> {
    const found = await this.store.privateRead(actor, LOGIN_AGENT, accountId), login = found?.state.login
    if (!found || !login?.receipt || !login.privateFiles) return null
    accountId = found.row.id
    const api = this.operations(actor)
    if (login.collected) { await this.finishLoginCleanup(actor, accountId, login); return null }
    if (!login.launched) return null
    let state = await api.inspect(login.receipt)
    if (state.state === 'not_started') { await this.failLogin(actor, accountId, login, 'signed_out'); return null }
    if (state.state === 'running' && Date.now() >= Date.parse(login.startedAt) + LOGIN_MS) state = await api.stop(login.receipt)
    if (state.state === 'exited') {
      if (state.exitCode === 0) {
        const file = await api.readPrivateFile(login.privateFiles, AUTH_FILE, 512 * 1024)
        await this.accounts.completeLogin(actor, LOGIN_AGENT, login.attemptId, credentials(file.buffer), null, true, found.row.id)
        await this.finishLoginCleanup(actor, accountId, { ...login, collected: true })
      } else await this.failLogin(actor, accountId, login, 'reauthentication_required')
      return null
    }
    if (state.state !== 'running') return null
    const logs = await api.logs(login.receipt, 16 * 1024)
    const output = (logs.stdout + '\n' + logs.stderr).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    const code = output.match(/\b([A-Z0-9]{4}-[A-Z0-9]{5})\b/)?.[1]
    if (!code || !output.includes('https://auth.openai.com/codex/device')) return null
    return { url: 'https://auth.openai.com/codex/device', code, expiresAt: new Date(Date.parse(login.startedAt) + LOGIN_MS).toISOString() }
  }
  async cancelLogin(actor: CodingActor, expectedRevision: number, accountId?: string) {
    const found = await this.store.privateRead(actor, LOGIN_AGENT, accountId)
    if (!found || found.row.revision !== expectedRevision || !found.state.login) throw new Error('coding_account_changed')
    accountId = found.row.id
    const login = found.state.login
    if (login.launched && login.receipt) {
      const state = await this.operations(actor).stop(login.receipt)
      if (state.state !== 'exited' && state.state !== 'not_started') throw new Error('coding_account_process_unsettled')
    }
    await this.failLogin(actor, accountId, login, 'signed_out')
  }
  private async failLogin(actor: CodingActor, accountId: string | undefined, login: Login, status: 'signed_out' | 'reauthentication_required') {
    // Keep a durable cleanup receipt before releasing volatile material.
    const found = await this.store.privateRead(actor, LOGIN_AGENT, accountId)
    if (!found || found.state.login?.attemptId !== login.attemptId) throw new Error('coding_login_superseded')
    await this.store.write(actor, LOGIN_AGENT, found.row.revision, { ...found.row, status }, { login: { ...login, collected: true } }, found.row.id)
    await this.finishLoginCleanup(actor, accountId, { ...login, collected: true })
  }
  private async finishLoginCleanup(actor: CodingActor, accountId: string | undefined, login: Login) {
    if (login.privateFiles) await this.operations(actor).releasePrivateFiles(login.privateFiles)
    const found = await this.store.privateRead(actor, LOGIN_AGENT, accountId)
    if (!found || found.state.login?.attemptId !== login.attemptId || !found.state.login.collected) return
    const { login: _login, ...state } = found.state
    await this.store.write(actor, LOGIN_AGENT, found.row.revision, found.row, state, found.row.id)
  }

  private async forProcess(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt) {
    const found = await this.store.forInvocation(actor, agent, receipt.invocationId)
    checkAttachment(receipt, found?.state.use?.privateFiles)
    return found
  }

  async attach(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt, sandbox: AgentSandboxProcess) {
    if (!sandbox.privateFiles) throw new Error('coding_private_process_unavailable')
    await this.accounts.reserve(actor, agent, receipt.invocationId)
    let found = await this.forProcess(actor, agent, receipt)
    if (!found?.state.use || !found.state.credentials) throw new Error('coding_account_changed')
    if (agent === 'claude' && found.row.method !== 'api_key') throw new Error('coding_account_key_required')
    if (!found.state.use.privateFiles) {
      const privateFiles = await sandbox.privateFiles.preparePrivateFiles(receipt)
      checkAttachment(receipt, privateFiles)
      await this.store.write(actor, agent, found.row.revision, found.row,
        { ...found.state, use: { ...found.state.use, privateFiles } }, found.row.id)
      found = await this.forProcess(actor, agent, receipt)
    }
    const use = found?.state.use, handle = use?.privateFiles
    if (!found || !use || !handle) throw new Error('coding_account_process_mismatch')
    if (!['reserved', 'attached'].includes(use.phase)) throw new Error('coding_account_use_settling')
    if (use.phase === 'reserved') {
      const content = found.row.method === 'account' ? found.state.credentials?.codexAuthJson : found.state.credentials?.apiKey
      if (!content) throw new Error('coding_account_login_required')
      const path = found.row.method === 'account' ? AUTH_FILE : 'api-key'
      const buffer = Buffer.from(content)
      try { await sandbox.privateFiles.writePrivateFile(handle, path, buffer, null) }
      catch (error) {
        const existing = await sandbox.privateFiles.readPrivateFile(handle, path, buffer.length).catch(() => { throw error })
        if (!Buffer.from(existing.buffer).equals(buffer)) throw error
      }
      await this.store.write(actor, agent, found.row.revision, found.row, { ...found.state, use: { ...use, phase: 'attached' } }, found.row.id)
    }
    return handle
  }
  async abortUnstarted(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt, sandbox: AgentSandboxProcess,
    reason: 'attach_failed' | 'inspect' | 'cancel') {
    let found = await this.forProcess(actor, agent, receipt)
    // Only the caller whose attachment failed knows that it never submitted a launch.
    // A missing pin during later cancellation is not evidence that the process stopped.
    if (!found?.state.use) return reason === 'attach_failed'
    if (found.state.use.phase !== 'aborting') {
      if (reason === 'inspect' || found.state.use.phase !== 'reserved') return false
      await this.store.write(actor, agent, found.row.revision, found.row,
        { ...found.state, use: { ...found.state.use, phase: 'aborting' } }, found.row.id)
      found = await this.forProcess(actor, agent, receipt)
    }
    if (!found?.state.use || found.state.use.phase !== 'aborting') throw new Error('coding_account_changed')
    const handle = found.state.use.privateFiles
    if (handle) {
      if (!sandbox.privateFiles) throw new Error('coding_private_process_unavailable')
      await sandbox.privateFiles.releasePrivateFiles(handle)
    }
    const { use: _use, ...state } = found.state
    await this.store.write(actor, agent, found.row.revision,
      found.row.status === 'stopping' ? { ...found.row, status: 'signed_out', identity: null } : found.row,
      found.row.status === 'stopping' ? {} : state, found.row.id)
    return true
  }
  async stopRequested(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt) {
    const found = await this.forProcess(actor, agent, receipt)
    return found?.row.status === 'stopping'
  }
  /** The original attachment proves quiescence; release prevents its process from claiming it later. */
  async cancelQuiescent(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt, sandbox: AgentSandboxProcess) {
    return this.collect(actor, agent, receipt, sandbox, true)
  }
  async collect(actor: CodingActor, agent: LocalAgent, receipt: AgentSandboxReceipt, sandbox: AgentSandboxProcess, requireQuiescence = false) {
    const found = await this.forProcess(actor, agent, receipt), use = found?.state.use
    if (!found || !use) return false
    if (!['attached', 'collected'].includes(use.phase) || !use.privateFiles || !sandbox.privateFiles)
      throw new Error('coding_account_process_mismatch')
    if (use.phase !== 'collected') {
      if (requireQuiescence && found.row.method !== 'account')
        await sandbox.privateFiles.readPrivateFile(use.privateFiles, 'api-key', 512 * 1024)
      const updated = found.row.method === 'account'
        ? credentials((await sandbox.privateFiles.readPrivateFile(use.privateFiles, AUTH_FILE, 512 * 1024)).buffer)
        : found.state.credentials
      if (!updated) throw new Error('coding_account_refresh_missing')
      await this.store.write(actor, agent, found.row.revision, found.row,
        { ...found.state, credentials: updated, use: { ...use, phase: 'collected' } }, found.row.id)
    }
    await sandbox.privateFiles.releasePrivateFiles(use.privateFiles)
    const latest = await this.forProcess(actor, agent, receipt)
    if (!latest || latest.row.id !== found.row.id || latest.state.use?.phase !== 'collected' ||
      latest.state.use.privateFiles?.attachmentId !== use.privateFiles.attachmentId ||
      latest.state.use.privateFiles.generation !== use.privateFiles.generation) throw new Error('coding_account_changed')
    const { use: _use, ...state } = latest.state
    await this.store.write(actor, agent, latest.row.revision,
      latest.row.status === 'stopping' ? { ...latest.row, status: 'signed_out', identity: null } : latest.row,
      latest.row.status === 'stopping' ? {} : state, latest.row.id)
    return true
  }
}
