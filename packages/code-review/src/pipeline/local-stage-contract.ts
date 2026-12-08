import type { ProjectPipelineExtensionDescriptor } from '@xpert-ai/contracts'
import { refs } from './contract.js'

export const localStageRefs = {
  bundle: 'code-review.local-bundle@1', correctness: 'code-review.local-correctness@1',
  security: 'code-review.local-security@1', verify: 'code-review.local-verify@1'
} as const
export const localReviewStageDescriptors: ProjectPipelineExtensionDescriptor[] = [
  { kind: 'schema', ref: localStageRefs.bundle },
  ...(['correctness', 'security', 'verify'] as const).map(pass => ({
    kind: 'operation' as const, ref: localStageRefs[pass], effects: 'isolated_write' as const,
    idempotency: 'keyed_receipt' as const, retry: 'after_confirmed_failure' as const, requiredCapabilities: [],
    inputs: { snapshot: { schemaRef: localStageRefs.bundle, cardinality: 'one' as const },
      ...(pass === 'verify' ? { candidates: { schemaRef: refs.findings, cardinality: 'collection' as const } } : {}) },
    outputs: { findings: refs.findings }
  }))
]
