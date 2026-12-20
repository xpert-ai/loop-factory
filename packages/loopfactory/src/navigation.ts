import { WORKBENCH_PROJECT_PIPELINES_TARGET, type WorkbenchNavigationOpenPayload } from '@xpert-ai/contracts'

/** The host resolves the current round and authorized Assistant for the selected run. */
export function pipelineTarget(projectId: string, instanceId: string): WorkbenchNavigationOpenPayload {
  if (!instanceId?.trim()) throw new Error('pipeline_instance_required')
  return { target: WORKBENCH_PROJECT_PIPELINES_TARGET, projectId, pipelineInstanceId: instanceId }
}
