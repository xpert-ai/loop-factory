import { createHash } from 'node:crypto'
import { AgentSandboxProcessCapability,
  agentOutputDeliverySchema, type AgentRuntimeDeliveryRecovery,
  type IAgentRuntimeStrategy, type AgentRuntimeContext, type AgentRuntimeStart,
  type AgentSandboxObservation, type AgentRuntimeHandle, type AgentRuntimeObservation, type AgentInvocationScope,
  type AgentRuntimeDeploymentSpec, type ManagedAgentRuntimeProfile } from '@xpert-ai/plugin-sdk'
import { CodingOutputDelivery, type DeliveryFingerprint } from './delivery.js'
import type { LocalAgent } from './accounts/state.js'
import { CodingAccountSessions } from './accounts/sessions.js'
import type { CodingActor } from './contracts.js'
import { handleFor, receiptFor, taskFile, resultSchema } from './handoff.js'
import { ZodError } from 'zod/v3'
import { rejectedLaunch, rejectedPreparation, rejectionObservation } from './admission.js'

class HandoffError extends Error {}

export abstract class SandboxCodingRuntime implements IAgentRuntimeStrategy {
  abstract readonly managedProfiles: readonly ManagedAgentRuntimeProfile[]
  abstract resolveManagedDeployment(reference: string, scope: Readonly<AgentInvocationScope>): Promise<AgentRuntimeDeploymentSpec | undefined>

  protected constructor(private readonly agent: LocalAgent, private readonly accounts: CodingAccountSessions,
    private readonly delivery: CodingOutputDelivery) {}

  private checkAgent(handle: AgentRuntimeHandle) {
    const pin = handle.metadata?.account
    // Codex process receipts predate managed accounts. New providers require an explicit pin.
    if (!pin && (this.agent === 'codex' || handle.metadata?.admission)) return
    if (!pin || typeof pin !== 'object' || !('agent' in pin) || pin.agent !== this.agent ||
      !('version' in pin) || pin.version !== 1) throw new Error('coding_account_provider_mismatch')
  }

  // Recovery observes the durable sandbox process receipt; it does not resume a native graph checkpoint.
  readonly capabilities = { recovery: 'session' as const, background: true, completionEvidence: 1 as const,
    delivery: { modes: ['files' as const], report: true, recovery: true },
    cancellation: true, interactions: false, idempotentCancellation: true }
  async start(request: AgentRuntimeStart, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    if (request.previous) return this.inspect(request.previous, context)
    const sandbox = context.capabilities.get(AgentSandboxProcessCapability)
    if (!sandbox) return rejectedLaunch(context.invocationId)
    let prepared
    try { prepared = await sandbox.prepare(context.invocationId) }
    catch (error) { return rejectedPreparation(context.invocationId, error) }
    const handle = handleFor(prepared)
    const receipt = receiptFor(handle, context.invocationId)
    // The provider registration name is intentionally opaque. Persist the stable
    // coding tool identity in the existing handle metadata for host projections.
    handle.metadata = { ...handle.metadata, codingToolId: this.agent, account: { version: 1, agent: this.agent },
      ...(request.input.delivery ? { delivery: agentOutputDeliverySchema.parse(request.input.delivery) } : {}) }
    const task = Buffer.from(taskFile(request.input.prompt, receipt, request.input.delivery))
    try { await sandbox.writeFile(receipt, 'task.md', task, null) }
    catch (error) {
      // A worker may stop after writing input but before persisting its handle.
      const prior = await sandbox.readFile(receipt, 'task.md', task.length).catch(() => { throw error })
      if (!Buffer.from(prior.buffer).equals(task)) throw error
    }
    await context.checkpoint({ status: 'running', handle })
    const actor = accountActor(context.scope)
    let privateFiles
    try { privateFiles = await this.accounts.attach(actor, this.agent, receipt, sandbox) }
    catch {
      const settled = await this.accounts.abortUnstarted(actor, this.agent, receipt, sandbox, 'attach_failed').catch(() => false)
      return { status: settled ? 'failed' : 'unknown', handle, error: 'Coding account preparation failed. Check the account View.',
        ...(settled ? { controlEvidence: completion(receipt, handle, 'failed') } : {}) }
    }
    let launched: AgentSandboxObservation
    try {
      launched = await sandbox.start(receipt, [`${receipt.executionDirectory}/task.md`, receipt.executionDirectory, privateFiles.directory],
        async () => { await context.checkpoint({ status: 'running', handle }) }, { privateFiles })
    } catch {
      // A lost response may follow a successful launch. Keep the original account and checkpoint.
      launched = { state: 'unknown' }
    }
    if (launched.state === 'unknown') return { status: 'unknown', handle, error: 'Launch outcome is unknown; inspect the original invocation.' }
    if (launched.state === 'running') return this.inspect(handle, context)
    return this.observe(handle, context, launched)
  }
  async inspect(handle: AgentRuntimeHandle, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    this.checkAgent(handle)
    const rejection = rejectionObservation(handle, context.invocationId)
    if (rejection) return rejection
    return this.observe(handle, context)
  }
  private async observe(handle: AgentRuntimeHandle, context: AgentRuntimeContext,
    terminal?: Extract<AgentSandboxObservation, { state: 'exited' | 'not_started' }>): Promise<AgentRuntimeObservation> {
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const receipt = receiptFor(handle, context.invocationId)
    const actor = accountActor(context.scope)
    if (handle.metadata?.account && await this.accounts.abortUnstarted(actor, this.agent, receipt, sandbox, 'inspect'))
      return { status: 'failed', handle, error: 'Coding account preparation was interrupted.', controlEvidence: completion(receipt, handle, 'failed') }
    const stopping = !!handle.metadata?.account && await this.accounts.stopRequested(actor, this.agent, receipt)
    const state = terminal ?? (stopping ? await sandbox.stop(receipt) : await sandbox.inspect(receipt))
    if (state.state !== 'exited' && state.state !== 'not_started') return { status: state.state === 'running' ? 'running' : 'unknown', handle }
    if (handle.metadata?.account) {
      try { await this.accounts.collect(actor, this.agent, receipt, sandbox) }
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
      const delivery = handle.metadata?.delivery ? agentOutputDeliverySchema.parse(handle.metadata.delivery) : undefined
      let reportPath = 'report.md'
      // Only a confirmed missing root report can select a different file. Never search the workspace.
      const primary = await read(reportPath, 256 * 1024).catch(error => {
        const path = delivery?.reportPath
        if (!(error instanceof HandoffError) || !path || ['report.md', 'result.json', 'task.md', 'candidate.json'].includes(path) ||
          /[*?\[\]{}]/.test(path)) throw error
        reportPath = path
        return undefined
      })
      const resultFile = await read('result.json', 64 * 1024)
      const result = parseResult(resultFile.buffer, context.invocationId)
      if (!primary && !result.evidence.includes(reportPath))
        throw new HandoffError('Coding CLI exited with code 0 but the declared handoff report is absent from result.json evidence.')
      const report = primary ?? await read(reportPath, 256 * 1024)
      const bytes = Buffer.from(report.buffer)
      if (createHash('sha256').update(bytes).digest('hex') !== report.sha256)
        throw new Error('Handoff report digest mismatch.')
      const text = bytes.toString('utf8')
      if (!text.trim() || !Buffer.from(text).equals(bytes) || bytes.length > 256 * 1024)
        throw new HandoffError('The handoff report must be nonempty UTF-8 within 256 KiB.')
      const artifacts = [{ path: reportPath, sha256: report.sha256, bytes: report.buffer.byteLength },
        { path: 'result.json', sha256: resultFile.sha256, bytes: resultFile.buffer.byteLength }]
      for (const path of new Set(result.evidence)) {
        if (artifacts.some(file => file.path === path)) continue
        const file = await read(path, 256 * 1024)
        artifacts.push({ path, sha256: file.sha256, bytes: file.buffer.byteLength })
      }
      const output = { text,
        data: { executionDirectory: receipt.executionDirectory, reportSha256: report.sha256,
          resultSha256: resultFile.sha256, ...result, artifacts, acceptance: 'agent-report-only' } }
      const deliveryFiles: DeliveryFingerprint[] = []
      const exported = delivery ? await this.delivery.collect(handle, { delivery, result: output }, context,
        deliveryFiles, delivery.reportPath === reportPath ? { path: reportPath, sha256: report.sha256, bytes: bytes.length, buffer: bytes } : undefined) : undefined
      if (!primary && (exported?.report?.status !== 'completed' || exported.report.path !== reportPath ||
        exported.report.sha256 !== report.sha256)) throw new Error('Handoff report collection is unconfirmed.')
      return { status: 'succeeded', handle, controlEvidence: completion(receipt, handle, 'succeeded'),
        result: { ...output, ...exported, data: deliveryFiles.length ? { ...output.data, deliveryFiles } : output.data } }
    } catch (error) {
      // Process termination is known. Invalid delivery is a failure, while authorization/transport errors retain their cause.
      if (!(error instanceof HandoffError)) throw error
      return { status: 'failed', handle, controlEvidence: completion(receipt, handle, 'failed'), error: error.message }
    }
  }
  recoverDelivery(handle: AgentRuntimeHandle, request: AgentRuntimeDeliveryRecovery,
    context: Pick<AgentRuntimeContext, 'invocationId' | 'scope' | 'capabilities' | 'signal'>) {
    this.checkAgent(handle)
    return this.delivery.collect(handle, request, context)
  }
  async cancel(handle: AgentRuntimeHandle, context: AgentRuntimeContext): Promise<AgentRuntimeObservation> {
    this.checkAgent(handle)
    const rejection = rejectionObservation(handle, context.invocationId, 'cancelled')
    if (rejection) return rejection
    const sandbox = context.capabilities.require(AgentSandboxProcessCapability)
    const receipt = receiptFor(handle, context.invocationId)
    const actor = accountActor(context.scope)
    if (handle.metadata?.account && await this.accounts.abortUnstarted(actor, this.agent, receipt, sandbox, 'cancel'))
      return { status: 'cancelled', handle, controlEvidence: completion(receipt, handle, 'cancelled') }
    const state = await sandbox.stop(receipt)
    if (state.state === 'unknown' && handle.metadata?.account) {
      try {
        if (await this.accounts.cancelQuiescent(actor, this.agent, receipt, sandbox))
          return { status: 'cancelled', handle, controlEvidence: completion(receipt, handle, 'cancelled') }
      } catch { /* A live, starting, missing or inaccessible original attachment is not termination evidence. */ }
    }
    const settled = state.state === 'exited' || state.state === 'not_started'
    if (settled && handle.metadata?.account) {
      try { await this.accounts.collect(actor, this.agent, receipt, sandbox) }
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
