import { accountDirectory, resolveAccountDirectory, toolIdSchema } from './tool-directory.js'
import { Injectable, BadRequestException } from '@nestjs/common'
import { readFile } from 'node:fs/promises'
import { z } from 'zod/v3'
import { ViewExtensionProvider, renderRemoteReactIframeHtml, type XpertViewProviderRuntime, type IXpertViewExtensionProvider } from '@xpert-ai/plugin-sdk'
import { WORKBENCH_NAVIGATION_OPEN_COMMAND, type XpertResolvedViewHostContext, type XpertExtensionViewManifest,
  type XpertRemoteComponentViewSchema, type XpertViewQuery, type XpertViewActionRequest, type XpertViewActionResult } from '@xpert-ai/contracts'
import { actorSchema } from '../extensions/schemas.js'
import { CodingIntegrations } from '../extensions/catalog.js'
import { ACCOUNT_PROVIDER, ACCOUNT_VIEW } from '../extensions/local-contributions.js'
import { CodingAgentAccountService } from './service.js'
import { CodingAccountStore } from './store.js'
import { accountIdSchema, accountLabelSchema, localAgentSchema } from './state.js'
import { ACCOUNT_FEATURE } from './middleware.js'
import { CodingAccountSessions } from './sessions.js'
import { brandIcons } from '../brand.js'

const title = { en_US: 'Coding Agent accounts', zh_Hans: 'Coding Agent 账号', zh_Hant: 'Coding Agent 帳號' }
const selection = z.object({ agent: localAgentSchema, accountId: accountIdSchema, revision: z.number().int().positive() }).strict()
const deviceSelection = selection.extend({ agent: z.literal('codex') })
const querySchema = z.object({ toolId: toolIdSchema.optional(), page: z.coerce.number().int().min(1).max(10000).default(1), accountId: accountIdSchema.optional() }).strict()
@Injectable()
@ViewExtensionProvider(ACCOUNT_PROVIDER)
export class CodingAccountView implements IXpertViewExtensionProvider {
  constructor(private readonly integrations: CodingIntegrations, private readonly accounts: CodingAgentAccountService,
    private readonly store: CodingAccountStore, private readonly sessions: CodingAccountSessions) {}
  supports(context: XpertResolvedViewHostContext) { return context.hostType === 'agent' }
  getViewManifests(_context: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!['agent.workbench.fixed', 'agent.workbench.main'].includes(slot)) return []
    return [{ key: ACCOUNT_VIEW, title, icon: brandIcons.accounts, hostType: 'agent', slot, order: 40, refreshable: true,
      activation: { requiredFeatures: [ACCOUNT_FEATURE] }, source: { provider: ACCOUNT_PROVIDER, plugin: '@xpert-ai/plugin-loopfactory' },
      ...(slot === 'agent.workbench.fixed' ? { workbench: { fixed: true, menu: { enabled: true, label: title, icon: brandIcons.accounts, order: 40 } } } : {}),
      clientCommands: [{ key: WORKBENCH_NAVIGATION_OPEN_COMMAND }],
      view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { isolation: 'iframe', entry: 'accounts' }, dataSource: { mode: 'platform' } },
      parameters: [{ key: 'page', type: 'number', label: { en_US: 'Page', zh_Hans: '页码', zh_Hant: '頁碼' } },
        { key: 'toolId', type: 'string', label: { en_US: 'Coding Agent', zh_Hans: '编程工具', zh_Hant: '程式設計工具' } },
        { key: 'accountId', type: 'string', label: { en_US: 'Account', zh_Hans: '账号', zh_Hant: '帳號' } }],
      dataSource: { mode: 'platform', querySchema: { supportsParameters: true, supportsSelection: true }, cache: { enabled: false } },
      actions: [
        { key: 'create_account', label: { en_US: 'Add account', zh_Hans: '新增账号', zh_Hant: '新增帳號' }, actionType: 'invoke' },
        { key: 'set_default', label: { en_US: 'Use by default', zh_Hans: '设为默认', zh_Hant: '設為預設' }, actionType: 'invoke' },
        { key: 'rename_account', label: { en_US: 'Rename account', zh_Hans: '修改名称', zh_Hant: '重新命名' }, actionType: 'invoke' },
        { key: 'start_login', label: { en_US: 'Account login', zh_Hans: '账号登录', zh_Hant: '登入帳號' }, actionType: 'invoke' },
        { key: 'cancel_login', label: { en_US: 'Cancel login', zh_Hans: '取消登录', zh_Hant: '取消登入' }, actionType: 'invoke' },
        { key: 'configure_key', label: { en_US: 'Save API key', zh_Hans: '保存 API Key', zh_Hant: '儲存 API 金鑰' }, actionType: 'invoke' },
        { key: 'sign_out', label: { en_US: 'Sign out', zh_Hans: '退出登录', zh_Hant: '登出' }, actionType: 'invoke' }
      ] }]
  }
  private actor(context: XpertResolvedViewHostContext, key: string) {
    if (!this.supports(context) || key !== ACCOUNT_VIEW) throw new BadRequestException('coding_account_view_unavailable')
    return actorSchema.parse({ tenantId: context.tenantId, organizationId: context.organizationId ?? null, userId: context.userId })
  }
  async getViewData(context: XpertResolvedViewHostContext, key: string, query: XpertViewQuery, runtime?: XpertViewProviderRuntime) {
    const actor = this.actor(context, key), { page, accountId, toolId } = querySchema.parse(query.parameters ?? {})
    const tools = await accountDirectory(runtime)
    const resolve = async () => resolveAccountDirectory(this.integrations, actor, tools,
      await this.integrations.sources(actor), { toolId, page, selectionId: query.selectionId })
    let directory = await resolve()
    const { adapter } = directory
    const agent = adapter?.agent ?? null
    const runtimeReady = agent !== null && await this.sessions.ready(actor, agent)
    const nativeLoginReady = !!adapter?.deviceLogin && runtimeReady
    const preference = agent ? await this.store.defaultSelection(actor, agent) : null
    let rows = agent ? await this.store.list(actor, agent) : []
    const selectedId = accountId ?? preference?.accountId ?? undefined
    let challenge: Awaited<ReturnType<CodingAccountSessions['observeLogin']>> = null
    let loginUnavailable = false
    if (agent && nativeLoginReady) {
      for (const row of rows) {
        try {
          const current = await this.sessions.observeLogin(actor, row.id)
          if (row.id === selectedId) challenge = current
        } catch { if (row.id === selectedId) loginUnavailable = true }
      }
      const refreshed = await resolve()
      if (refreshed.selected?.descriptor.id !== directory.selected?.descriptor.id || refreshed.adapter?.agent !== agent)
        throw new BadRequestException('coding_source_changed')
      directory = refreshed
      rows = await this.store.list(actor, agent)
    }
    const row = rows.find(item => item.id === selectedId)
    const { items, total, pageSize, selected, missingSelection, selectedTool } = directory
    const encryptionReady = this.store.cipher.configured()
    const pending = row?.status === 'signing_in' || row?.status === 'stopping'
    const methods = adapter ? [
      ...(adapter.deviceLogin ? [{ action: 'start_login', enabled: nativeLoginReady && encryptionReady }] : []),
      ...(adapter.apiKey ? [{ action: 'configure_key', enabled: encryptionReady }] : [])
    ] : []
    const allowedActions = adapter ? ['create_account', ...(row ? ['rename_account',
      ...(row.status === 'ready' ? ['set_default', 'sign_out'] : []),
      ...(adapter.deviceLogin && row.status === 'signing_in' ? ['cancel_login'] : []),
      ...methods.filter(m => !pending && m.enabled && (m.action !== 'start_login' || row.status !== 'ready')).map(m => m.action)
    ] : [])] : []
    return { items, meta: { page: directory.page, pageSize, total, tools: directory.tools, selectedTool: selectedTool ?? null,
      selected: selected ?? null, missingSelection,
      localManagement: adapter ? { encryptionReady, nativeLoginReady, methods, allowedActions,
        disabled: selected?.status.reason === 'claude_runtime_disabled' } : null,
      accounts: rows.map(item => ({ id: item.id, label: item.label, state: item.status, method: item.method,
        isDefault: item.id === preference?.accountId, inUse: !!item.activeInvocationId })),
      defaultAccountId: preference?.accountId ?? null, defaultRevision: preference?.revision ?? null,
      missingAccountSelection: !!adapter && !!accountId && !row,
      account: row ? { id: row.id, label: row.label, agent: row.agent, revision: row.revision,
        method: row.method, state: row.status, identity: row.identity, inUse: !!row.activeInvocationId,
        isDefault: row.id === preference?.accountId,
        encryptionReady: this.store.cipher.configured(), nativeLoginReady, challenge, loginUnavailable,
        executionReady: runtimeReady && row.status === 'ready', executionReason: runtimeReady ? '' : 'coding_private_process_unavailable' } : null } }
  }
  async executeViewAction(context: XpertResolvedViewHostContext, key: string, action: string, request: XpertViewActionRequest): Promise<XpertViewActionResult> {
    const actor = this.actor(context, key)
    if (!['create_account','set_default','rename_account','start_login','cancel_login','configure_key','sign_out'].includes(action))
      throw new BadRequestException('coding_account_action_unavailable')
    const { agent } = z.object({ agent: localAgentSchema }).parse(request.input)
    // Credential actions use the current registration and account ownership, never a tool from the client catalog.
    const adapter = [...this.integrations.localAccounts(actor).values()].find(item => item.agent === agent)
    if (!adapter) throw new BadRequestException('coding_account_source_unavailable')
    if (action === 'create_account') {
      const input = z.object({ agent: localAgentSchema, accountId: accountIdSchema, label: accountLabelSchema }).strict().parse(request.input)
      await this.store.create(actor, input.agent, input.accountId, input.label)
    } else if (action === 'set_default') {
      const input = selection.extend({ defaultRevision: z.number().int().positive().nullable() }).strict().parse(request.input)
      await this.store.setDefault(actor, input.agent, input.accountId, input.revision, input.defaultRevision)
    } else if (action === 'rename_account') {
      const input = selection.extend({ label: accountLabelSchema }).strict().parse(request.input)
      await this.store.rename(actor, input.agent, input.accountId, input.revision, input.label)
    } else if (action === 'start_login') {
      const input = deviceSelection.parse(request.input)
      await this.sessions.startLogin(actor, input.revision, input.accountId)
    } else if (action === 'cancel_login') {
      const input = deviceSelection.parse(request.input)
      await this.sessions.cancelLogin(actor, input.revision, input.accountId)
    } else if (action === 'configure_key') {
      const input = selection.extend({ apiKey: z.string().min(1).max(16384) }).strict().parse(request.input)
      await this.accounts.configureKey(actor, input.agent, input.revision, input.apiKey, input.accountId)
    } else if (action === 'sign_out') {
      const input = selection.extend({ revision: z.number().int().positive() }).strict().parse(request.input)
      await this.accounts.signOut(actor, input.agent, input.revision, input.accountId)
    } else throw new BadRequestException('coding_account_action_unavailable')
    return { success: true, refresh: true }
  }
  async getRemoteComponentEntry(context: XpertResolvedViewHostContext, key: string, component: XpertRemoteComponentViewSchema['component']) {
    this.actor(context, key)
    if (component.entry !== 'accounts') throw new BadRequestException('coding_account_view_unavailable')
    const [appScript, appCss] = await Promise.all((['app.js','app.css'] as const).map(name => readFile(new URL(`../remote-components/accounts/${name}`, import.meta.url), 'utf8')))
    return { html: renderRemoteReactIframeHtml({ title: 'Coding Agent accounts', reactUmd: '', reactDomUmd: '', appScript: appScript!, appCss: appCss! }), contentType: 'text/html; charset=utf-8' as const }
  }
}
