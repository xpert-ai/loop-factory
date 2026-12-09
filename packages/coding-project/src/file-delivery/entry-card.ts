import { Logger } from '@nestjs/common'
import type { RunnableConfig } from '@langchain/core/runnables'
import { emitResourceCard } from '@xpert-ai/plugin-sdk'
import { NAMESPACE } from '../constants'

const logger = new Logger('FileDeliveryEntryCard')

export async function emitFilePipelineCard(
  projectId: string,
  result: { caseId: string; instanceId: string },
  title: string,
  config?: RunnableConfig
): Promise<boolean> {
  // Starting has committed. A presentation failure must never replay the mutation.
  try {
    await emitResourceCard({
      resource: { namespace: NAMESPACE, type: 'package-pipeline', id: result.caseId },
      title,
      open: {
        target: 'assistant.project', projectId,
        viewKey: 'platform.project-tasks__timeline',
        parameters: { initialTab: 'pipeline', pipelineInstanceId: result.instanceId }
      }
    }, config)
    return true
  } catch {
    logger.warn('Package pipeline started; entry card emission unavailable')
    return false
  }
}
