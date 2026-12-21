import {
  agentPipelineTemplateReferenceSchema, type ProjectPipelineCatalog, type ProjectPipelineDirectory,
  type ProjectPipelineSavedConfiguration, type XpertAppRoleDefinition
} from '@xpert-ai/contracts'

export const packageTarget = { contributionKey: 'loopfactory-files', templateRef: 'loopfactory.package-local@1.1.0' }
export const packageSop = 'loopfactory.package-local@1'
const entry = { memberKey: 'package-entry' }

export const projectPipelines = {
  scenarios: [{
    sopKey: packageSop, title: { en_US: 'Local package delivery', zh_Hans: '本地软件包交付' },
    launchAssistant: entry, targets: [packageTarget]
  }],
  entrypoints: [
    { assistant: { primary: true }, projectTypeKey: 'coding', sopKeys: [packageSop] },
    { assistant: entry, projectTypeKey: 'coding', sopKeys: [packageSop] }
  ]
} satisfies ProjectPipelineDirectory

type Template = ProjectPipelineCatalog['items'][number]
type Configuration = ProjectPipelineSavedConfiguration['configuration']
export type Scenario = { key: string; refs: readonly string[] } & (
  | { status: 'scenario-adapter'; contributionKey: string }
  | { status: 'declarative-template'; component: string }
)

function installation(configuration: Configuration) {
  const result = agentPipelineTemplateReferenceSchema.safeParse(configuration.binding.parameters?.pipelineTemplate)
  return result.success ? result.data : null
}

export function scenarioTemplates(catalog: ProjectPipelineCatalog, sop: Scenario) {
  return catalog.items.filter(({ contributionKey, configuration }) => {
    if (!sop.refs.includes(configuration.binding.templateRef)) return false
    if (sop.status === 'scenario-adapter') {
      // Native saved bindings have no contributor field. A conflicting registration is ambiguous.
      return contributionKey === sop.contributionKey && configuration.binding.parameters?.pipelineTemplate === undefined &&
        !catalog.items.some(other => other.contributionKey !== contributionKey &&
          other.configuration.binding.templateRef === configuration.binding.templateRef)
    }
    const ref = installation(configuration)
    return ref?.key === sop.component && contributionKey === 'agent-pipeline:' + ref.bindingId + ':' + ref.key
  })
}

// Saved bindings carry the configuration, not the contribution key. Resolve against exactly one
// authorized catalog entry and require the same pinned installation for declarative templates.
export function boundTemplate(templates: Template[], saved: ProjectPipelineSavedConfiguration) {
  const { templateRef, parameters } = saved.configuration.binding
  const matches = templates.filter(({ configuration }) => {
    if (configuration.binding.templateRef !== templateRef) return false
    if (configuration.binding.parameters?.pipelineTemplate === undefined) return parameters?.pipelineTemplate === undefined
    const expected = installation(configuration)
    const actual = installation(saved.configuration)
    return expected && actual && expected.bindingId === actual.bindingId && expected.key === actual.key &&
      expected.version === actual.version && expected.digest === actual.digest && expected.contentDigest === actual.contentDigest
  })
  return matches.length === 1 ? matches[0] : undefined
}

// Dedicated providers keep ordinary PR, workflow diagnostics and previously published tools independent.
function role(key: string, en_US: string, zh_Hans: string, projection: string, tools: string[]): XpertAppRoleDefinition {
  const review = projection.startsWith('review-')
  const provider = review ? 'loopfactory-package-review' : 'loopfactory-package-files'
  return { key, title: { en_US, zh_Hans }, requiredFeatures: [review ? 'code_review.core' : 'coding_project.file_delivery'],
    access: { views: [], tools: tools.map(toolName => ({ provider, toolName, operations: ['call'], projection })) } }
}
const review = ['code_review_context', 'code_review_file', 'code_review_source', 'code_review_complete']

export const appRoles = [
  role('package-entry', 'Local package workbench', '本地包工作台', 'file-entry', ['file_delivery_start', 'file_delivery_get', 'file_delivery_revise']),
  role('developer', 'Implementation coordinator', '实现协调', 'file-implementation', ['file_delivery_context', 'file_delivery_register_task']),
  role('verifier', 'Independent verification', '独立执行验证', 'file-verification', ['file_delivery_context', 'file_delivery_submit_verification']),
  role('delivery', 'Local delivery', '本地包交付', 'file-delivery', ['file_delivery_context', 'file_delivery_export']),
  role('correctness', 'Correctness review', '正确性审查', 'review-correctness', review),
  role('security', 'Security review', '安全审查', 'review-security', review),
  role('review-verifier', 'Review verification', '审查复核', 'review-verification', [...review, 'code_review_candidates'])
]
