import { Inject, Injectable } from '@nestjs/common'
import { AgentRuntimeStrategy, AgentSandboxProcessCapability,
  agentOutputDeliverySchema, type AgentRuntimeDeliveryRecovery,
  type IAgentRuntimeStrategy, type AgentRuntimeContext, type AgentRuntimeStart,
  type AgentRuntimeHandle, type AgentRuntimeObservation, type AgentInvocationScope,
  type AgentRuntimeDeploymentSpec, type ManagedAgentRuntimeProfile } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery } from './delivery.js'
import { CONFIG, codexScript, proxyEnvironment, type Config } from './config.js'
import { CodingAccountSessions } from './accounts/sessions.js'
import type { CodingActor } from './contracts.js'
import { handleFor, receiptFor, taskFile, resultSchema } from './handoff.js'
import { ZodError } from 'zod/v3'
import { rejectedLaunch, rejectionObservation } from './admission.js'

class HandoffError extends Error {}

export const CODEX_PROVIDER = 'loopfactory-codex'
@Injectable()
@AgentRuntimeStrategy(CODEX_PROVIDER)
export class LoopFactoryCodex implements IAgentRuntimeStrategy {
  // Recovery observes the durable sandbox process receipt; it does not resume a native graph checkpoint.
  readonly capabilities = { recovery: 'session' as const, background: true, completionEvidence: 1 as const,
    delivery: { modes: ['files' as const], report: true, recovery: true },
    cancellation: true, interactions: false, idempotentCancellation: true }
  readonly managedProfiles: readonly ManagedAgentRuntimeProfile[] = [{ reference: 'codex-sandbox', version: '1',
    title: 'LoopFactory Codex · Sandbox', toolName: 'delegate_loopfactory_codex', environment: 'sandbox',
    description: 'Delegate a coding task through files in the authorized project sandbox.' }]
  constructor(@Inject(CONFIG) private readonly readConfig: () => Promise<Config>, private readonly accounts: CodingAccountSessions, private readonly delivery: CodingOutputDelivery) {}

  async resolveManagedDeployment(reference: string, scope: Readonly<AgentInvocationScope>): Promise<AgentRuntimeDeploymentSpec | undefined> {
    const config = await this.readConfig()
    if (!config.enabled || !scope.projectId || reference !== 'codex-sandbox') return undefined
    return { type: 'sandbox', command: '/bin/bash', args: ['-lc', codexScript, 'loopfactory', config.executable, config.model ?? ''],
      environment: { ...proxyEnvironment(config),
        ...(config.baseUrl ? { OPENAI_BASE_URL: config.baseUrl } : {}) },
      ...(config.model ? { model: config.model } : {}), timeoutMs: config.timeoutSeconds * 1000 }
  }

  async start(request: AgentRuntimeStart, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    if (request.previous) return this.inspect(request.previous, context)
    const sandbox = context.capabilities.get(AgentSandboxProcessCapability)
    if (!sandbox) return rejectedLaunch(context.invocationId)
    const receipt = await sandbox.prepare(context.invocationId), handle = handleFor(receipt)
    handle.metadata = { ...handle.metadata, account: { version: 1, agent: 'codex' },
      ...(request.input.delivery ? { delivery: agentOutputDeliverySchema.parse(request.input.delivery) } : {}) }
    const task = Buffer.from(taskFile(request.input.prompt, receipt, request.input.delivery))
    try { await sandbox.writeFile(receipt, 'task.md', task, null) }
    catch (error) {
      // A worker may stop after writing input but before persisting its handle.
      const prior = await sandbox.readFile(receipt, 'task.md', task.length).catch(() => { throw error })
      if (!Buffer.from(prior.buffer).equals(task)) throw error
    }
    await context.checkpoint({ status: 'running', handle })
    let privateFiles
    try { privateFiles = await this.accounts.attach(accountActor(context.scope), receipt, sandbox) }
    catch {
      const settled = await this.accounts.abortUnstarted(accountActor(context.scope), context.invocationId, sandbox).catch(() => false)
      return { status: settled ? 'failed' : 'unknown', handle, error: 'Coding account preparation failed. Check the account View.',
        ...(settled ? { controlEvidence: completion(receipt, handle, 'failed') } : {}) }
    }
    let launched
    try {
      launched = await sandbox.start(receipt, [`${receipt.executionDirectory}/task.md`, receipt.executionDirectory, privateFiles.directory],
        async () => { await context.checkpoint({ status: 'running', handle }) }, { privateFiles })
    } catch {
      try { await this.accounts.collect(accountActor(context.scope), context.invocationId, sandbox) }
      catch { return { status: 'unknown', handle, error: 'Original process and account state require observation.' } }
      return { status: 'failed', handle, error: 'Coding process did not start.', controlEvidence: completion(receipt, handle, 'failed') }
    }
    if (launched.state === 'unknown') return { status: 'unknown', handle, error: 'Launch outcome is unknown; inspect the original invocation.' }
    return this.inspect(handle, context)
  }
  async inspect(handle: AgentRuntimeHandle, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    const rejection = rejectionObservation(handle, context.invocationId)
    if (rejection) return rejection
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const receipt = receiptFor(handle, context.invocationId)
    if (handle.metadata?.account && await this.accounts.abortUnstarted(accountActor(context.scope), context.invocationId, sandbox, true))
      return { status: 'failed', handle, error: 'Coding account preparation was interrupted.', controlEvidence: completion(receipt, handle, 'failed') }
    const stopping = !!handle.metadata?.account && await this.accounts.stopRequested(accountActor(context.scope), context.invocationId)
    const state = stopping ? await sandbox.stop(receipt) : await sandbox.inspect(receipt)
    if (state.state !== 'exited' && state.state !== 'not_started') return { status: state.state === 'running' ? 'running' : 'unknown', handle }
    if (handle.metadata?.account) {
      try { await this.accounts.collect(accountActor(context.scope), context.invocationId, sandbox) }
      catch { return { status: 'unknown', handle, error: 'Coding account update awaits collection from the original process.' } }
    }
    if (stopping || state.state === 'not_started' && state.reason === 'cancelled')
      return { status: 'cancelled', handle, controlEvidence: completion(receipt, handle, 'cancelled') }
    if (state.state === 'not_started') return { status: 'failed', handle,
      controlEvidence: completion(receipt, handle, 'failed'), error: 'Coding process was rejected before launch. Check the execution environment capabilities.' }
    if (state.exitCode !== 0) return { status: 'failed', handle,
      controlEvidence: completion(receipt, handle, 'failed'), error: `Coding CLI exited with code ${state.exitCode}.` }
    const read = async (path: string, limit: number) => {
      try { return await sandbox.readFile(receipt, path, limit) }
      catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
          throw new HandoffError(`Coding CLI exited with code 0 but handoff file ${path} is missing (ENOENT).`)
        throw error
      }
    }
    try {
      const report = await read('report.md', 256 * 1024)
      const resultFile = await read('result.json', 64 * 1024)
      const result = parseResult(resultFile.buffer, context.invocationId)
      const artifacts = [{ path: 'report.md', sha256: report.sha256, bytes: report.buffer.byteLength },
        { path: 'result.json', sha256: resultFile.sha256, bytes: resultFile.buffer.byteLength }]
      for (const path of new Set(result.evidence)) {
        if (artifacts.some(file => file.path === path)) continue
        const file = await read(path, 256 * 1024)
        artifacts.push({ path, sha256: file.sha256, bytes: file.buffer.byteLength })
      }
      const output = { text: Buffer.from(report.buffer).toString('utf8'),
        data: { executionDirectory: receipt.executionDirectory, reportSha256: report.sha256,
          resultSha256: resultFile.sha256, ...result, artifacts, acceptance: 'agent-report-only' } }
      const exported = handle.metadata?.delivery ? await this.delivery.collect(handle, {
        delivery: agentOutputDeliverySchema.parse(handle.metadata.delivery), result: output }, context) : {}
      return { status: 'succeeded', handle, controlEvidence: completion(receipt, handle, 'succeeded'),
        result: { ...output, ...exported } }
    } catch (error) {
      // Process termination is known. Invalid delivery is a failure, while authorization/transport errors retain their cause.
      if (!(error instanceof HandoffError)) throw error
      return { status: 'failed', handle, controlEvidence: completion(receipt, handle, 'failed'), error: error.message }
    }
  }
  recoverDelivery(handle: AgentRuntimeHandle, request: AgentRuntimeDeliveryRecovery,
    context: Pick<AgentRuntimeContext, 'invocationId' | 'scope' | 'capabilities' | 'signal'>) {
    return this.delivery.collect(handle, request, context)
  }
  async cancel(handle: AgentRuntimeHandle, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    const rejection = rejectionObservation(handle, context.invocationId, 'cancelled')
    if (rejection) return rejection
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const receipt = receiptFor(handle, context.invocationId)
    if (handle.metadata?.account && await this.accounts.abortUnstarted(accountActor(context.scope), context.invocationId, sandbox))
      return { status: 'cancelled', handle, controlEvidence: completion(receipt, handle, 'cancelled') }
    const state = await sandbox.stop(receipt)
    if (state.state === 'unknown' && handle.metadata?.account) {
      try {
        if (await this.accounts.cancelQuiescent(accountActor(context.scope), context.invocationId, sandbox))
          return { status: 'cancelled', handle, controlEvidence: completion(receipt, handle, 'cancelled') }
      } catch { /* A live, starting, missing or inaccessible original attachment is not termination evidence. */ }
    }
    const settled = state.state === 'exited' || state.state === 'not_started'
    if (settled && handle.metadata?.account) {
      try { await this.accounts.collect(accountActor(context.scope), context.invocationId, sandbox) }
      catch { return { status: 'cancelling', handle, error: 'Coding account update awaits collection from the original process.' } }
    }
    return { status: settled ? 'cancelled' : state.state === 'running' ? 'cancelling' : 'unknown', handle,
      ...(settled ? { controlEvidence: completion(receipt, handle, 'cancelled') } : {}) }
  }
}

function parseResult(buffer: Uint8Array, invocationId: string) {
  try {
    const result = resultSchema.parse(JSON.parse(Buffer.from(buffer).toString('utf8')))
    if (result.invocationId !== invocationId) throw new HandoffError('Result belongs to a different invocation.')
    return result
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof ZodError)
      throw new HandoffError(`Invalid result.json: ${error.message.slice(0,1500)}`)
    throw error
  }
}

function completion(receipt: ReturnType<typeof receiptFor>, handle: AgentRuntimeHandle,
  outcome: 'succeeded' | 'failed' | 'cancelled'): AgentRuntimeObservation['controlEvidence'] {
  return { version: 1, source: 'provider', subject: { kind: 'invocation', id: receipt.invocationId },
    scope: 'operation', state: 'settled', outcome, sessionId: handle.sessionId!, runId: handle.runId!,
    receiptKey: `${receipt.environmentId}:${receipt.processId}`, observedAt: new Date().toISOString() }
}

function accountActor(scope: Readonly<AgentInvocationScope>): CodingActor {
  return { tenantId: scope.tenantId, organizationId: scope.organizationId ?? null, userId: scope.userId }
}
