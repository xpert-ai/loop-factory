// Only the authorized recovery adapter may reconstruct a missing dispatch.
// A delegation card locates an attempt. The original scoped Invocation and the
// versioned project exports, never conversation proximity, prove ownership.
import { AgentRuntimeFactoryCapability, ProjectTasksRuntimeCapability, type ProjectPipelineAssistantContext } from '@xpert-ai/plugin-sdk'
import { canonical } from '../constants'
import { dispatchSchema, FileDeliveryError, runtimeScopeSchema } from './contracts'
import { assertDelivery, resolveSource, sourceActor } from './project-exports'
import { codingIntegrations, matchesControl, matchesInvocation, runtimeBindingSchema } from './runtime-handoff'
import type { FileDeliveryStore } from './store'

type Operation = Awaited<ReturnType<FileDeliveryStore['operation']>>

export async function recoverDispatch(store: FileDeliveryStore, c: ProjectPipelineAssistantContext, row: Operation) {
  const { executor, work } = c
  if (row.phase !== 'implementation' || row.runtimeScope || row.runtimeBinding || row.outputs ||
    !executor.executionId || executor.executionId !== row.id || !executor.conversationId) return
  const graph = await store.capabilities.require(ProjectTasksRuntimeCapability).graph(c)
  if (graph.projectId !== c.projectId || graph.diagnostics?.length !== 0) return
  const parents = graph.executions.filter(item => item.sourceKey === row.id)
  const [parent] = parents
  if (parents.length !== 1 || !parent.id || !parent.agentKey || parent.agentExecutionId !== executor.executionId ||
    parent.xpertId !== executor.xpertId || parent.createdById !== c.actor.userId ||
    parent.conversationId !== executor.conversationId || parent.status !== 'failed' || !parent.completedAt ||
    parent.invocationId || parent.dispatchRequestId || parent.dispatchState || !parent.delegations?.length) return
  const others = graph.executions.filter(item => item.id !== parent.id &&
    (item.conversationId === executor.conversationId || item.agentExecutionId === executor.executionId))
  if (parent.delegations.length !== 1 || others.length !== 1)
    throw new FileDeliveryError('file_dispatch_identity_ambiguous')
  const [child] = others, [link] = parent.delegations
  if (child.conversationId !== executor.conversationId || child.createdById !== c.actor.userId ||
    !child.id || !child.dispatchRequestId || !child.invocationId || child.id !== link.id || child.taskId !== link.taskId || child.invocationId !== link.invocationId ||
    child.dispatchState !== 'submitted' || child.invocationStatus !== 'succeeded' || child.status !== 'succeeded') return
  const pipeline = await store.active(c, row, 'reconcile')
  const node = pipeline.nodes.find(item => item.id === work.nodeInstanceId)
  if (!node?.executionIds?.includes(parent.id) || !node.taskIds?.includes(parent.taskId))
    throw new FileDeliveryError('file_operation_identity_conflict')
  const scope = runtimeScopeSchema.parse({ tenantId: c.actor.tenantId, organizationId: c.actor.organizationId,
    userId: c.actor.userId, projectId: c.projectId, workspaceId: executor.workspaceId, xpertId: executor.xpertId,
    conversationId: executor.conversationId, executionId: executor.executionId, agentKey: parent.agentKey })
  const api = store.capabilities.require(AgentRuntimeFactoryCapability).createScopedApi(scope)
  const invocation = await api.inspect(child.invocationId)
  const request = invocation.request.dispatch
  const task = request?.projectTask
  if (!matchesInvocation(scope, child.invocationId, invocation) || invocation.scope.parentExecutionId !== scope.executionId ||
    request?.requestId !== child.dispatchRequestId || !request.replyTo || !('xpertId' in request.replyTo) ||
    request.replyTo.xpertId !== scope.xpertId || request.replyTo.conversationId !== scope.conversationId ||
    request.replyTo.agentKey !== scope.agentKey || task?.purpose?.type !== 'implementation' ||
    task.projectId !== c.projectId || task.projectTaskId !== child.taskId || task.taskExecutionId !== child.id)
    throw new FileDeliveryError('file_runtime_scope_mismatch')
  if (!matchesControl(invocation) || invocation.controlEvidence?.state !== 'settled' || invocation.status !== 'succeeded' ||
      !invocation.result) throw new FileDeliveryError('file_implementation_unconfirmed')
  const catalog = store.capabilities.require(codingIntegrations)
  const actor = sourceActor(c.actor)
  const { bindingId, provider, reference, revision } = invocation.request.target
  const contribution = catalog.pin(actor, invocation.request.target)
  const selected = await resolveSource(store, c.actor, row, api, 'inspect')
  if (!selected || contribution.id !== row.context.parameters.codingSource || !catalog.projectSource(actor, contribution) ||
      canonical(selected) !== canonical({ bindingId, provider, reference, revision }))
    throw new FileDeliveryError('file_runtime_source_mismatch')
  assertDelivery(row, invocation)
  const dispatch = dispatchSchema.parse({ schemaVersion: 1, operationId: row.id, taskId: child.taskId,
    executionId: child.id, invocationId: child.invocationId, summary: 'Recovered verified project task dispatch.' })
  const runtimeBinding = runtimeBindingSchema.parse({ version: 1, target: selected, dispatch, contribution })
  return { dispatch, invocation, registration: { runtimeScope: scope, runtimeBinding } }
}
