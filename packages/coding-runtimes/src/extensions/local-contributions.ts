import { Inject, Injectable } from '@nestjs/common'
import type { AgentInvocation } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import type { CodingActor, CodingContribution, CodingContributionDescriptor } from '../contracts.js'
import { CodingAgentAccountService } from '../accounts/service.js'
import { CodingContributionProvider } from './provider.js'
import { CONFIG, type Config } from '../config.js'
import { CODEX_PROVIDER } from '../codex.js'
import { CLAUDE_PROVIDER } from '../claude.js'
import { handoffSchema } from './schemas.js'

export const CODEX_INTEGRATION = 'loopfactory_runtimes.codex_files'
export const ACCOUNT_PROVIDER = 'loopfactory_runtimes.accounts'
export const ACCOUNT_VIEW = 'accounts'
export const ACCOUNT_VIEW_KEY = `${ACCOUNT_PROVIDER}__${ACCOUNT_VIEW}`
export const CLAUDE_INTEGRATION = 'loopfactory_runtimes.claude_files'

abstract class LocalFileContribution implements CodingContribution {
  abstract readonly descriptor: CodingContributionDescriptor
  constructor(private readonly accounts: CodingAgentAccountService) {}
  async status(actor: CodingActor) { return { ...await this.accounts.status(actor, this.descriptor.agent),
    management: { provider: ACCOUNT_PROVIDER, viewKey: ACCOUNT_VIEW_KEY, selectionId: this.descriptor.id } } }
  handoff(invocation: Readonly<AgentInvocation>) {
    const directory = `.agent-invocations/${z.string().uuid().parse(invocation.id)}`
    const original = z.object({ executionDirectory: z.literal(`/workspace/${directory}`) }).passthrough().parse(invocation.result?.data)
    const { executionDirectory, ...result } = original
    return handoffSchema.parse({ invocationId: result.invocationId, directory,
      decision: result.decision, summary: result.summary, artifacts: result.artifacts })
  }
}

@Injectable()
@CodingContributionProvider(CODEX_INTEGRATION)
export class CodexFileContribution extends LocalFileContribution {
  readonly descriptor: CodingContributionDescriptor = { id: CODEX_INTEGRATION, contractVersion: 1,
    label: { en_US: 'LoopFactory account', zh_Hans: 'LoopFactory 账号', zh_Hant: 'LoopFactory 帳號' }, agent: 'codex', sourceId: ACCOUNT_PROVIDER,
    runtime: { provider: CODEX_PROVIDER, reference: 'codex-sandbox' }, handoff: { schema: 'loopfactory.files', version: 1 } }
  constructor(accounts: CodingAgentAccountService) { super(accounts) }
}

@Injectable()
@CodingContributionProvider(CLAUDE_INTEGRATION)
export class ClaudeFileContribution extends LocalFileContribution {
  readonly descriptor: CodingContributionDescriptor = { id: CLAUDE_INTEGRATION, contractVersion: 1,
    label: { en_US: 'Claude Code API key', zh_Hans: 'Claude Code API Key', zh_Hant: 'Claude Code API 金鑰' }, agent: 'claude', sourceId: ACCOUNT_PROVIDER,
    runtime: { provider: CLAUDE_PROVIDER, reference: 'claude-sandbox' }, handoff: { schema: 'loopfactory.files', version: 1 } }
  constructor(accounts: CodingAgentAccountService, @Inject(CONFIG) private readonly readConfig: () => Promise<Config>) {
    super(accounts)
  }
  async status(actor: CodingActor) {
    const status = await super.status(actor)
    const config = await this.readConfig()
    return config.enabled && config.claudeEnabled ? status :
      { ...status, state: 'unavailable' as const, reason: 'claude_runtime_disabled' }
  }
}

/** Only the actual registered implementations can manage credentials in this plugin. */
export function localAccountAdapter(contribution: CodingContribution) {
  const { agent, sourceId } = contribution.descriptor
  if (sourceId !== ACCOUNT_PROVIDER) return null
  if (agent === 'codex' && contribution instanceof CodexFileContribution && contribution.descriptor.id === CODEX_INTEGRATION)
    return { agent: 'codex', deviceLogin: true, apiKey: true } as const
  if (agent === 'claude' && contribution instanceof ClaudeFileContribution && contribution.descriptor.id === CLAUDE_INTEGRATION)
    return { agent: 'claude', deviceLogin: false, apiKey: true } as const
  return null
}
