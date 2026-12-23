import { brandIcons } from '../brand'
import { Injectable, HttpException } from '@nestjs/common'
import { AIMessage } from '@langchain/core/messages'
import { z } from 'zod/v3'
import { defineAgentTool, AgentInvocationRuntimeCapability, ProjectPipelineCommandsRuntimeCapability, AgentMiddlewareStrategy, type AgentMiddleware, type IAgentMiddlewareStrategy,
  type IAgentMiddlewareContext, type ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import type { TAgentMiddlewareMeta } from '@xpert-ai/contracts'
import { FileDeliveryStore } from './store'
import { FileDeliveryStages } from './stages'
import { FileImplementation } from './implementation'
import { PACKAGE_FILES, FILE_DELIVERY, FILE_FEATURE, FileDeliveryError, runtimeScopeSchema } from './contracts'
import { identity, label } from '../constants'
import { startFailure, revisionFailure, RevisionUnconfirmed } from './start-errors'
import { emitFilePipelineCard } from './entry-card'

export const fileRoleSchema = z.object({ role: z.enum(['entry', 'developer', 'verifier', 'delivery']) }).strict()
type Options = z.output<typeof fileRoleSchema>
export const fileToolAllowlist = {
  entry: ['file_delivery_start', 'file_delivery_get', 'file_delivery_revise'],
  developer: ['file_delivery_context', 'file_delivery_register_task'],
  verifier: ['file_delivery_context', 'file_delivery_submit_verification'],
  delivery: ['file_delivery_context', 'file_delivery_export']
} as const
const operation = z.object({ operationId: z.string().uuid() }).strict()

@Injectable() @AgentMiddlewareStrategy(FILE_DELIVERY)
export class FileDeliveryMiddleware implements IAgentMiddlewareStrategy<Options> {
  constructor(private readonly store: FileDeliveryStore, private readonly stages: FileDeliveryStages,
    private readonly implementation: FileImplementation) {}
  readonly meta: TAgentMiddlewareMeta = {
    name: FILE_DELIVERY, icon: brandIcons.delivery, label: label('File package delivery', '文件软件包交付'), features: [FILE_FEATURE],
    description: label('Role-scoped tools for native package pipelines.', '原生项目流水线中按角色授权的文件交付工具。'),
    configSchema: { type: 'object', properties: { role: { type: 'string', enum: ['entry', 'developer', 'verifier', 'delivery'] } },
      required: ['role'], additionalProperties: false }
  }
  getToolNames(options: Options) { return fileToolAllowlist[fileRoleSchema.parse(options).role] }
  createMiddleware(options: Options, context: IAgentMiddlewareContext): AgentMiddleware {
    const { role } = fileRoleSchema.parse(options)
    const scope = (): ProjectPipelineContext => {
      if (!context.projectId || !context.conversationId || !context.xpertId) throw new FileDeliveryError('file_project_conversation_required')
      return { projectId: context.projectId, actor: { tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId } }
    }
    const call = async (action: () => Promise<unknown>) => {
      try { return JSON.stringify(await action()) }
      catch (error) {
        if (error instanceof FileDeliveryError) return JSON.stringify({ ok: false, code: error.code, message: error.message,
          nextAction: 'inspect_contract_or_report_blocker', retryGuidance: 'Do not repeat unchanged input. Correct the identified file/identity issue, or report the configuration/authorization blocker.' })
        if (error instanceof z.ZodError) return JSON.stringify({ ok: false, code: 'file_contract_invalid',
          issues: error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })) })
        if (error instanceof HttpException) {
          const detail = z.object({ code: z.string().regex(/^[A-Z][A-Z0-9_]{0,100}$/) }).safeParse(error.getResponse())
          return JSON.stringify({ ok: false, code: detail.success ? detail.data.code : `file_platform_http_${error.getStatus()}`,
            nextAction: 'report_blocker', message: 'The platform rejected this operation. Preserve the case/task identities and report this code; do not repeat unchanged calls or invent replacement IDs.' })
        }
        throw error
      }
    }
    const allowed: readonly string[] = fileToolAllowlist[role]
    const tools = [
      defineAgentTool(async (input, config) => {
        let expectedCaseId: string | undefined
        try {
          const c = scope()
          expectedCaseId = identity(c.projectId, input.requestKey, 'package-local')
          const commands = context.runtime.capabilities?.get(ProjectPipelineCommandsRuntimeCapability)
          if (!commands) throw new FileDeliveryError('file_pipeline_runtime_unavailable')
          const result = await this.store.start(c, input.requestKey, input, commands)
          if (!result.instanceId) return JSON.stringify(result)
          const entryCardSent = await emitFilePipelineCard(c.projectId,
            { caseId: result.caseId, instanceId: result.instanceId }, input.title, config)
          return JSON.stringify({ ...result, entryCardSent })
        } catch (error) { return JSON.stringify(startFailure(error, input.requestKey, expectedCaseId)) }
      }, {
        name: 'file_delivery_start', schema: z.object({ workflow: z.enum(['plugin', 'package']).optional().describe('plugin selects Xpert插件开发. package selects local software delivery.'), requestKey: z.string().min(1).max(200),
          title: z.string().min(1).max(240), requirement: z.string().min(1).max(32000), bindingId: z.string().uuid().optional()
            .describe('Optional. Omit to use the current Project\'s unique binding for this workflow. If selecting among multiple bindings, use an exact ID returned by loopfactory_preflight. Never fabricate a UUID or use a placeholder.') }).strict(),
        description: 'Start a local package or Xpert plugin development pipeline (workflow=plugin) in the current Project for the authorized requirement. Omit bindingId when no explicit selection is needed: the service selects the unique configured binding for that workflow. Use loopfactory_preflight to discover actual bindings and prerequisites when needed. Keep requestKey stable on retries. Six independent roles are required. Read failure phase/outcome before correcting inputs; unknown outcomes require inspection. On success a resource card opens this pipeline; briefly confirm the start and finish, as assigned roles own execution. entryCardSent=false means only the display event failed, not the start; never replay work to resend a card. Never duplicate Project tasks.',
        metadata: { toolName: label('Start package delivery', '发起本地包交付') }
      }),
      defineAgentTool(input => call(() => this.store.progress(scope(), input.caseId)), {
        name: 'file_delivery_get', schema: z.object({ caseId: z.string().uuid() }).strict(),
        description: 'Read progress and blockers for this Project case. requirementState=current means this round uses the saved requirement. An unconfirmed revision does not prove a new round started. nativeModelBudget covers platform model calls only. Report a current model budget blocker to the user without retrying, revising the requirement or raising limits. This read never starts or resumes work.',
        metadata: { toolName: label('Read delivery progress', '读取交付进度') }
      }),
      defineAgentTool(input => call(async () => {
        try { return await this.store.revise(scope(), input) }
        catch (error) {
          if (error instanceof RevisionUnconfirmed) return revisionFailure(error, input.caseId, input.expectedRevision)
          throw error
        }
      }), {
        name: 'file_delivery_revise', schema: z.object({ caseId: z.string().uuid(), expectedRevision: z.number().int().positive(),
          requirement: z.string().min(1).max(32000) }).strict(),
        description: 'After an explicit authorized rework request, submit the full revised requirement for a case awaiting_new_subject. Preserve original requirements and include concrete feedback. Preserve expectedRevision and the exact requirement on retries. A confirmed retry returns the original round. Cannot revise active work or approve delivery.',
        metadata: { toolName: label('Revise delivery requirement', '提交返工需求') }
      }),
      defineAgentTool(input => call(() => this.stages.context(scope(), context, input.operationId,
        context.runtime.capabilities?.get(AgentInvocationRuntimeCapability))), {
        name: 'file_delivery_context', schema: operation,
        description: 'Read the current assigned operation, specification, exact file schemas and input evidence. A file reference is project-relative; NsJail mounts Project files at /workspace. Read only evidence for your assigned role and keep all identifiers exact.',
        metadata: { toolName: label('Read assigned file contract', '读取当前文件契约') }
      }),
      defineAgentTool(input => call(() => this.implementation.register(scope(), runtimeScopeSchema.parse({ tenantId: context.tenantId,
        organizationId: context.organizationId, userId: context.userId, projectId: context.projectId, workspaceId: context.workspaceId,
        xpertId: context.xpertId, conversationId: context.conversationId, executionId: context.executionId, agentKey: context.agentKey }), input,
        context.runtime.capabilities?.get(AgentInvocationRuntimeCapability))), {
        name: 'file_delivery_register_task', schema: operation.extend({ taskId: z.string().uuid(), executionId: z.string().uuid() }),
        description: 'Register the exact Project task execution already dispatched by this developer conversation to an authorized Runtime with the LoopFactory file-handoff contribution. Use returned execution IDs, never a runtime binding ID. Registration completes dispatch only; the platform waits for this original Invocation. Then finish this turn.',
        metadata: { toolName: label('Register implementation task', '登记真实实现任务') }
      }),
      defineAgentTool(input => call(() => this.stages.submitVerification(scope(), context, input.operationId)), {
        name: 'file_delivery_submit_verification', schema: operation,
        description: 'Submit verification.json already written in this operation workingDirectory. Evidence paths are relative to the Project root: include the complete workingDirectory prefix from file_delivery_context, not bare filenames or absolute /workspace paths. Each evidence file is at most 256 KiB. Its operationId, candidateDigest and evidence SHA-256/byte counts must match. A pass requires actual check evidence. Existing immutable submission is returned on retry.',
        metadata: { toolName: label('Submit independent verification', '提交独立验证报告') }
      }),
      defineAgentTool(input => call(() => this.stages.export(scope(), context, input.operationId, input.summary)), {
        name: 'file_delivery_export', schema: operation.extend({ summary: z.string().min(1).max(12000) }),
        description: 'Export the already verified original package bytes into Project files and seal the delivery receipt. Requires current passing verification and reviewed findings within the configured severity policy. Does not rebuild, install into host, publish or grant formal acceptance.',
        metadata: { toolName: label('Export verified package', '导出已验证软件包') }
      })
    ].filter(item => allowed.includes(item.name))
    const middleware: AgentMiddleware = { name: FILE_DELIVERY, tools }
    if (role === 'developer') middleware.wrapModelCall = async (request, handler) => {
      if (await this.implementation.registered(scope(), context))
        return new AIMessage('Implementation registration is complete. The native pipeline collects the original task outcome; independent verification, Code Review and delivery remain with their assigned roles. Registration does not grant acceptance.')
      return handler(request)
    }
    return middleware
  }
}

/** The App-managed provider uses the same operation checks as the original file workflow. */
@Injectable() @AgentMiddlewareStrategy(PACKAGE_FILES)
export class PackageFileMiddleware implements IAgentMiddlewareStrategy<Options> {
  constructor(private readonly original: FileDeliveryMiddleware) {}
  get meta() { return { ...this.original.meta, name: PACKAGE_FILES } }
  getToolNames(options: Options) { return this.original.getToolNames(options) }
  createMiddleware(options: Options, context: IAgentMiddlewareContext): AgentMiddleware {
    return { ...this.original.createMiddleware(options, context), name: PACKAGE_FILES }
  }
}
