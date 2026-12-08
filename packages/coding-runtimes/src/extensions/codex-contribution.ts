import { Injectable } from '@nestjs/common'
import type { AgentInvocation } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import type { CodingActor, CodingContribution, CodingContributionDescriptor } from '../contracts.js'
import { CodingAgentAccountService } from '../accounts/service.js'
import { CodingContributionProvider } from './provider.js'
import { handoffSchema } from './schemas.js'

export const CODEX_INTEGRATION = 'loopfactory_runtimes.codex_files'
export const ACCOUNT_PROVIDER = 'loopfactory_runtimes.accounts'
export const ACCOUNT_VIEW = 'accounts'
@Injectable()
@CodingContributionProvider(CODEX_INTEGRATION)
export class CodexFileContribution implements CodingContribution {
  readonly descriptor: CodingContributionDescriptor = { id: CODEX_INTEGRATION, contractVersion: 1,
    label: { en_US: 'LoopFactory account', zh_Hans: 'LoopFactory 账号' }, agent: 'codex', sourceId: 'loopfactory_runtimes.accounts',
    runtime: { provider: 'loopfactory-codex', reference: 'codex-sandbox' }, handoff: { schema: 'loopfactory.files', version: 1 } }
  constructor(private readonly accounts: CodingAgentAccountService) {}
  async status(actor: CodingActor) { return { ...await this.accounts.status(actor, this.descriptor.agent),
    management: { provider: ACCOUNT_PROVIDER, viewKey: `${ACCOUNT_PROVIDER}__${ACCOUNT_VIEW}`, selectionId: this.descriptor.id } } }
  handoff(invocation: Readonly<AgentInvocation>) {
    const directory = `.agent-invocations/${z.string().uuid().parse(invocation.id)}`
    const original = z.object({ executionDirectory: z.literal(`/workspace/${directory}`) }).passthrough().parse(invocation.result?.data)
    const { executionDirectory, ...result } = original
    return handoffSchema.parse({ invocationId: result.invocationId, directory,
      decision: result.decision, summary: result.summary, artifacts: result.artifacts })
  }
}
