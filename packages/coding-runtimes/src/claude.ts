import { Inject, Injectable } from '@nestjs/common'
import { AgentRuntimeStrategy, type AgentInvocationScope, type AgentRuntimeDeploymentSpec,
  type ManagedAgentRuntimeProfile } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery } from './delivery.js'
import { CodingAccountSessions } from './accounts/sessions.js'
import { SandboxCodingRuntime } from './sandbox-runtime.js'
import { CONFIG, proxyEnvironment, type Config } from './config.js'

export const CLAUDE_PROVIDER = 'loopfactory-claude'

// The shell sees only the task and attachment paths. Read the key after clearing inherited
// CLI settings. Pass task content on stdin so text never becomes a command-line option.
export const claudeScript = [
  'set -eu',
  'umask 077',
  'test -s "$5/api-key"',
  'private_home=$(mktemp -d /tmp/loopfactory-claude.XXXXXX)',
  'export HOME="$private_home" CLAUDE_CONFIG_DIR="$private_home/config" TMPDIR="$private_home/tmp"',
  'mkdir -p "$CLAUDE_CONFIG_DIR" "$TMPDIR"',
  'ANTHROPIC_API_KEY=$(cat "$5/api-key")',
  'test -n "$ANTHROPIC_API_KEY"',
  'export ANTHROPIC_API_KEY',
  'model=(); if [ -n "$2" ]; then model=(--model "$2"); fi',
  'tools=Read,Edit,Bash',
  'exec "$1" --bare --print --setting-sources user --strict-mcp-config --no-session-persistence --permission-mode dontAsk --tools "$tools" --allowedTools "$tools" "${model[@]}" < "$3" > /dev/null'
].join('\n')

@Injectable()
@AgentRuntimeStrategy(CLAUDE_PROVIDER)
export class LoopFactoryClaude extends SandboxCodingRuntime {
  readonly managedProfiles: readonly ManagedAgentRuntimeProfile[] = [{ reference: 'claude-sandbox', version: '1',
    title: 'LoopFactory Claude Code · Sandbox', toolName: 'delegate_loopfactory_claude', environment: 'sandbox',
    description: 'Delegate a coding task to Claude Code in the authorized project sandbox with file handoff.' }]

  constructor(@Inject(CONFIG) private readonly readConfig: () => Promise<Config>, accounts: CodingAccountSessions,
    delivery: CodingOutputDelivery) { super('claude', accounts, delivery) }

  async resolveManagedDeployment(reference: string, scope: Readonly<AgentInvocationScope>): Promise<AgentRuntimeDeploymentSpec | undefined> {
    const config = await this.readConfig()
    if (!config.enabled || !config.claudeEnabled || !scope.projectId || reference !== 'claude-sandbox') return undefined
    const proxy = Object.entries(proxyEnvironment(config)).map(([name, value]) => `${name}=${value}`)
    return { type: 'sandbox', command: '/usr/bin/env',
      args: ['-i', 'PATH=/usr/local/bin:/usr/bin:/bin', ...proxy, '/bin/bash', '-c', claudeScript,
        'loopfactory-claude', config.claudeExecutable, config.claudeModel ?? ''],
      environment: {}, ...(config.claudeModel ? { model: config.claudeModel } : {}), timeoutMs: config.timeoutSeconds * 1000 }
  }
}
