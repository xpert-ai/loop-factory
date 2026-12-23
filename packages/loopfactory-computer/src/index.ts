import 'reflect-metadata'
import { readFileSync } from 'node:fs'
import { Injectable } from '@nestjs/common'
import { XpertServerPlugin, type AgentInvocation, type XpertPlugin } from '@xpert-ai/plugin-sdk'
import { CodingContributionProvider, type ProjectFileContribution, type VerifiedProjectExport } from '@loopfactory/runtimes/extensions'
import type { CodingContributionDescriptor, CodingFileHandoff } from '@loopfactory/runtimes/contracts'

const native = 'loopfactory_computer.codex_native'
const platform = 'loopfactory_computer.codex_platform'

abstract class CodexFiles implements ProjectFileContribution {
  abstract readonly descriptor: CodingContributionDescriptor

  // A user-scoped catalog query has neither a Computer session nor an authorized invocation.
  async status() {
    return { state: 'unavailable' as const, reason: 'runtime_check_required' }
  }

  handoff(invocation: Readonly<AgentInvocation>, verified?: VerifiedProjectExport): CodingFileHandoff {
    const { provider, reference } = this.descriptor.runtime
    const data = invocation.result?.data
    const control = invocation.controlEvidence
    if (!verified || !invocation.scope.projectId || invocation.request.target.provider !== provider ||
      invocation.request.target.reference !== reference || invocation.completionEvidence !== 2 ||
      control?.source !== 'provider' || control.state !== 'settled' || control.outcome !== 'succeeded' ||
      control.subject?.kind !== 'invocation' || control.subject.id !== invocation.id ||
      !data || typeof data !== 'object' || !('workingDirectory' in data) ||
      data.workingDirectory !== '/workspace/projects/' + invocation.scope.projectId)
      throw new Error('computer_handoff_unverified')
    const result = verified.result
    if (!result || typeof result !== 'object' || !('operationId' in result) || result.operationId !== verified.operationId ||
      !('decision' in result) ||
      !('summary' in result) || typeof result.summary !== 'string' || !result.summary.trim() ||
      result.summary.length > 12000 || Object.keys(result).some(key => !['operationId', 'decision', 'summary'].includes(key)))
      throw new Error('computer_handoff_result_invalid')
    const decision = result.decision
    if (decision !== 'completed' && decision !== 'blocked' && decision !== 'needs_input')
      throw new Error('computer_handoff_decision_invalid')
    return { invocationId: invocation.id, directory: verified.directory, decision, summary: result.summary,
      artifacts: verified.artifacts }
  }
}

function descriptor(id: string, reference: string, en_US: string, zh_Hans: string, zh_Hant: string): CodingContributionDescriptor {
  return { id, contractVersion: 1, agent: 'codex', sourceId: 'platform.computer',
    runtime: { provider: 'codex-computer', reference }, label: { en_US, zh_Hans, zh_Hant },
    handoff: { schema: 'loopfactory.files', version: 1 } }
}

@Injectable()
@CodingContributionProvider(native, 'platform.computer')
export class NativeCodexFiles extends CodexFiles {
  readonly descriptor = descriptor(native, 'managed-codex-native', 'Codex · Computer account', 'Codex · 云电脑个人账号', 'Codex · 雲端電腦個人帳號')
}

@Injectable()
@CodingContributionProvider(platform, 'platform.computer')
export class PlatformCodexFiles extends CodexFiles {
  readonly descriptor = descriptor(platform, 'managed-codex-computer', 'Codex · Computer platform model', 'Codex · 云电脑平台模型', 'Codex · 雲端電腦平台模型')
}

@XpertServerPlugin({ providers: [NativeCodexFiles, PlatformCodexFiles] })
class LoopFactoryComputerModule {}

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const plugin: XpertPlugin = {
  meta: { name: manifest.name, version: manifest.version, level: manifest.xpert.plugin.level,
    artifactNamespace: manifest.xpert.plugin.artifactNamespace, author: 'XpertAI', category: 'integration',
    displayName: 'LoopFactory Computer', description: 'Use Codex Computer file exports with the LoopFactory local package pipeline.' },
  register() { return { module: LoopFactoryComputerModule, global: true } }
}
export default plugin
