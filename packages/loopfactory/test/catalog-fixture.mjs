import { randomUUID } from 'node:crypto'

export function installedTemplate(key) {
  const reference = { kind: 'pipeline_template', key, bindingId: randomUUID(),
    version: '1.0.0', digest: 'a'.repeat(64), contentDigest: 'b'.repeat(64) }
  return { contributionKey: 'agent-pipeline:' + reference.bindingId + ':' + key,
    parameters: { pipelineTemplate: reference } }
}
