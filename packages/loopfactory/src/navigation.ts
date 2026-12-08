import { WORKBENCH_PROJECT_PIPELINES_TARGET, type WorkbenchNavigationOpenPayload } from '@xpert-ai/contracts'

/** Cross-scenario discovery uses the Project page, not the current Assistant's Project workspace. */
export function pipelineTarget(projectId: string, instanceId?: string): WorkbenchNavigationOpenPayload {
  return { target: WORKBENCH_PROJECT_PIPELINES_TARGET, projectId,
    ...(instanceId ? { pipelineInstanceId: instanceId } : {}) }
}
