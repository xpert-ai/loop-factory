import { pluginSop } from './project-creation.js'
import { boundTemplate, scenarioTemplates, packageSop, type Scenario } from './project-sops.js'
import {
  ProjectPipelineCatalogRuntimeCapability, ProjectPipelineConfigurationRuntimeCapability,
  type ProjectPipelineContext, type RuntimeCapabilityReader
} from '@xpert-ai/plugin-sdk'
import type { ProjectPipelineCatalog, ProjectPipelineSavedConfiguration } from '@xpert-ai/contracts'
import { CodingIntegrationsCapability } from '@loopfactory/runtimes/contracts'

export type SetupCheck = { key: string; state: 'passed' | 'blocked' | 'unverified'; code: string }
export type SetupReport = {
  sopKey: string
  state: 'blocked' | 'needs_verification'
  bindingId: string | null
  bindings: Array<{ id: string; revision: number; templateRef: string }>
  moreBindings: boolean
  checks: SetupCheck[]
  sources: Array<{ id: string; label: { en_US: string; zh_Hans: string }; state: string;
    management?: { provider: string; viewKey: string; selectionId?: string } }>
  nextActions: string[]
}

/** Read-only, current-project checks. A configuration receipt is never an execution grant. */
export async function inspectSetup(registry: RuntimeCapabilityReader, context: ProjectPipelineContext,
  catalog: ProjectPipelineCatalog, sop: Scenario, bindingId?: string): Promise<SetupReport> {
  const checks: SetupCheck[] = []
  const add = (key: string, state: SetupCheck['state'], code: string) => checks.push({ key, state, code })
  const result: SetupReport = { sopKey: sop.key, state: 'blocked', bindingId: null,
    bindings: [], moreBindings: false, checks, sources: [], nextActions: [] }
  if (!sop.refs.length) {
    add('definition', 'blocked', 'sop_not_implemented')
    return result
  }
  const templates = scenarioTemplates(catalog, sop)
  add('definition', templates.length ? 'passed' : 'blocked', templates.length ? 'template_available' : 'template_not_in_project')
  if (!templates.length) { result.nextActions.push('open_project_configuration'); return result }

  const api = registry.require(ProjectPipelineCatalogRuntimeCapability)
  let binding: ProjectPipelineSavedConfiguration | undefined
  if (bindingId) {
    // The host scopes this lookup. Never hide a denied/cross-project binding behind an empty successful report.
    binding = await api.binding(context, bindingId, { protocol: 3 })
    if (!boundTemplate(templates, binding)) throw new Error('sop_binding_mismatch')
    result.bindings = [{ id: binding.id, revision: binding.revision, templateRef: binding.configuration.binding.templateRef }]
  } else {
    let after: string | undefined
    const matches: ProjectPipelineSavedConfiguration[] = []
    const seen = new Set<string>()
    for (let page = 0; page < 10; page++) {
      const batch = await api.bindings(context, { after, limit: 100, protocol: 3 })
      for (const item of batch.items) if (boundTemplate(templates, item) && !seen.has(item.id)) {
        seen.add(item.id); matches.push(item)
      }
      after = batch.next ?? undefined
      if (!after) break
    }
    result.moreBindings = Boolean(after)
    result.bindings = matches.map(item => ({ id: item.id, revision: item.revision, templateRef: item.configuration.binding.templateRef }))
    if (matches.length === 1 && !result.moreBindings) binding = matches[0]
  }
  if (!binding) {
    add('binding', 'blocked', result.bindings.length || result.moreBindings ? 'binding_selection_required' : 'binding_required')
    result.nextActions.push(result.bindings.length ? 'select_binding' : 'configure_pipeline')
  } else {
    result.bindingId = binding.id
    add('binding', 'passed', 'binding_found')
    const checker = registry.get(ProjectPipelineConfigurationRuntimeCapability)
    if (!checker) add('configuration', 'unverified', 'configuration_check_unavailable')
    else {
      const check = await checker.check(context, binding.configuration)
      add('configuration', check.valid ? 'passed' : 'blocked', check.valid ? 'configuration_valid' : 'configuration_invalid')
      if (!check.valid) result.nextActions.push('open_project_configuration')
    }
    const assignments = Object.values(binding.configuration.binding.executorBindings ?? {})
      .filter(item => item.kind === 'assistant')
    const candidates = boundTemplate(templates, binding)?.assistants ?? []
    const published = assignments.length > 0 && assignments.every(item => item.kind === 'assistant' &&
      candidates.some(assistant => assistant.id === item.selectionKey && assistant.appointmentId === item.appointmentId &&
        assistant.roleKey === item.roleKey && Boolean(assistant.publishedVersion)))
    add('roles', published ? 'passed' : 'blocked', published ? 'roles_published' : 'roles_unavailable')
    if (!published) result.nextActions.push('publish_and_bind_roles')
  }

  if (sop.key === packageSop || sop.key === pluginSop) {
    const integrations = registry.get(CodingIntegrationsCapability)
    if (!integrations) add('accounts', 'blocked', 'coding_integrations_unavailable')
    else {
      const sources = await integrations.sources({ ...context.actor, organizationId: context.actor.organizationId ?? null })
      const selected = binding?.configuration.binding.parameters?.codingSource ?? 'auto'
      const candidates = sources.filter(({ descriptor, status }) => selected === 'auto'
        ? status.reason !== 'runtime_check_required' : descriptor.id === selected)
      result.sources = candidates.map(({ descriptor, status }) => ({ id: descriptor.id, label: descriptor.label,
        state: status.state, ...(status.management ? { management: status.management } : {}) }))
      if (selected !== 'auto' && candidates.length !== 1) {
        add('accounts', 'blocked', 'coding_source_missing')
        result.nextActions.push('open_project_configuration')
      } else if (candidates.some(({ status }) => status.reason === 'runtime_check_required')) {
        add('accounts', 'unverified', 'coding_runtime_check_required')
      } else {
        const configured = candidates.some(source => source.status.state === 'ready')
        add('accounts', configured ? 'passed' : 'blocked', configured ? 'coding_source_configured' : 'coding_source_required')
        if (!configured) result.nextActions.push('configure_coding_account')
      }
    }
  }
  if (sop.key === 'loopfactory.frontend@1') {
    add('preview', 'unverified', 'preview_access_check_required')
    add('browser', 'unverified', 'browser_interaction_check_required')
    result.nextActions.push('verify_preview_access', 'verify_browser_interactions')
  }
  if (sop.key === 'loopfactory.release@1') {
    if (binding) {
      const { operator, verifier } = binding.configuration.binding.executorBindings ?? {}
      const independent = operator?.kind === 'assistant' && verifier?.kind === 'assistant'
        && operator.selectionKey !== verifier.selectionKey
      add('independence', independent ? 'passed' : 'blocked', independent ? 'distinct_release_roles' : 'independent_verifier_required')
      if (!independent) result.nextActions.push('bind_independent_verifier')
    }
    add('candidate', 'unverified', 'candidate_acceptance_check_required')
    add('target', 'unverified', 'release_authorization_check_required')
    add('verification', 'unverified', 'target_verification_check_required')
    result.nextActions.push('verify_candidate_acceptance', 'verify_release_authorization', 'verify_target_access')
  }
  // Public catalog metadata does not prove a role's model, executor permissions, quota or live environment.
  add('execution', 'unverified', 'role_execution_check_required')
  result.nextActions.push('verify_role_runtime_and_model')
  result.state = checks.some(check => check.state === 'blocked') ? 'blocked' : 'needs_verification'
  return result
}
