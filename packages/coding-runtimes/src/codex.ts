import { Inject, Injectable } from '@nestjs/common'
import { AgentRuntimeStrategy, type AgentInvocationScope, type AgentRuntimeDeploymentSpec,
  type ManagedAgentRuntimeProfile } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery } from './delivery.js'
import { CodingAccountSessions } from './accounts/sessions.js'
import { SandboxCodingRuntime } from './sandbox-runtime.js'
import { CONFIG, codexScript, proxyEnvironment, type Config } from './config.js'

export const CODEX_PROVIDER = 'loopfactory-codex'
@Injectable()
@AgentRuntimeStrategy(CODEX_PROVIDER)
export class LoopFactoryCodex extends SandboxCodingRuntime {
  readonly managedProfiles: readonly ManagedAgentRuntimeProfile[] = [{ reference: 'codex-sandbox', version: '1',
    title: 'LoopFactory Codex · Sandbox', toolName: 'delegate_loopfactory_codex', environment: 'sandbox',
    description: 'Delegate a coding task through files in the authorized project sandbox.' }]
  constructor(@Inject(CONFIG) private readonly readConfig: () => Promise<Config>, accounts: CodingAccountSessions,
    delivery: CodingOutputDelivery) { super('codex', accounts, delivery) }

  async resolveManagedDeployment(reference: string, scope: Readonly<AgentInvocationScope>): Promise<AgentRuntimeDeploymentSpec | undefined> {
    const config = await this.readConfig()
    if (!config.enabled || !scope.projectId || reference !== 'codex-sandbox') return undefined
    return { type: 'sandbox', command: '/bin/bash', args: ['-lc', codexScript, 'loopfactory', config.executable, config.model ?? ''],
      environment: { ...proxyEnvironment(config),
        ...(config.baseUrl ? { OPENAI_BASE_URL: config.baseUrl } : {}) },
      ...(config.model ? { model: config.model } : {}), timeoutMs: config.timeoutSeconds * 1000 }
  }
}
