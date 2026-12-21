import { Inject, Injectable } from '@nestjs/common'
import { z } from 'zod/v3'
import { ProjectAccessRuntimeCapability, ProjectPipelineCommandsRuntimeCapability, ProjectPipelineCatalogRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type RuntimeCapabilityRegistry, type ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import { ReviewError, type Scope } from '../domain.js'
import type { PipelineTarget, PublicationMode } from '../automation-contract.js'
import { digest, evidenceId, pipelineParametersSchema } from './contract.js'
import { repositoryPipelineConfiguration, reviewPipelineConfiguration, localReviewPipelineConfiguration, lightweightReviewPipelineConfiguration } from './configuration.js'
import { reviewPipelineCatalogSchema, reviewPipelineConfigureSchema, reviewTemplateSources, reviewTemplateSource,
  type ReviewSource } from './setup-contract.js'

export const reviewTemplateRefs = Object.keys(reviewTemplateSources)
export const projectContext = (s: Scope, projectId: string): ProjectPipelineContext => ({ projectId,
  actor: { tenantId: s.tenantId, organizationId: s.organizationId, userId: s.userId } })
@Injectable()
export class ReviewPipelineCatalog {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityRegistry) {}
  async list(s: Scope, projectId: string, source: ReviewSource) {
    const context = projectContext(s, projectId)
    await this.capabilities.require(ProjectAccessRuntimeCapability).assertManage(context)
    const catalog = await this.capabilities.require(ProjectPipelineCatalogRuntimeCapability).list(context)
    if (!catalog.canManage) throw new ReviewError('pipeline_project_unavailable')
    return reviewPipelineCatalogSchema.parse({
      templates: catalog.items.flatMap(({ contributionKey, configuration, form, assistants }) => {
        if (!form || reviewTemplateSource(configuration.binding.templateRef) !== source) return []
        return [{ contributionKey, templateRef: configuration.binding.templateRef, sourceKind: source,
          title: configuration.template.title, version: configuration.template.version,
          description: form.description ?? {}, assistantSlots: form.assistantSlots.map(slot => ({ ...slot,
            candidates: assistants.filter(item => item.roleKey === configuration.binding.executorBindings?.[slot.slot]?.roleKey) })),
          parameters: pipelineParametersSchema.parse(configuration.binding.parameters) }]
      })
    })
  }
  async configure(s: Scope, projectId: string, request: z.infer<typeof reviewPipelineConfigureSchema>) {
    const input = reviewPipelineConfigureSchema.parse(request)
    // Only installed, source-compatible templates and currently authorized Assistants may be configured.
    const catalog = await this.list(s, projectId, input.sourceKind)
    const template = catalog.templates.find(item => item.templateRef === input.templateRef && item.contributionKey === input.contributionKey)
    if (!template) throw new ReviewError('pipeline_template_unavailable')
    if (Object.keys(input.appointmentIds).length !== template.assistantSlots.length || template.assistantSlots.some(slot =>
      !slot.candidates.some(item => item.appointmentId === input.appointmentIds[slot.slot]))) throw new ReviewError('pipeline_assistant_required')
    const { sourceKind, ...configuration } = input
    const saved = await this.capabilities.require(ProjectPipelineCatalogRuntimeCapability).configure(projectContext(s, projectId), configuration)
    const target = { projectId, bindingId: saved.bindingId }
    await this.validate(s, target, sourceKind)
    return target
  }
  async configurePublication(s: Scope, target: PipelineTarget, mode: Exclude<PublicationMode, 'confirm'>) {
    const saved = await this.validate(s, target)
    const configuration = repositoryPipelineConfiguration(saved.configuration, mode)
    const { bindingId } = await this.capabilities.require(ProjectPipelineCommandsRuntimeCapability).configure(
      projectContext(s, target.projectId), { requestId: evidenceId(target.bindingId, configuration.binding.templateRef), configuration })
    return bindingId
  }
  async validate(s: Scope, target: PipelineTarget, source: 'github' | 'local_git' = 'github', mode: PublicationMode = 'confirm') {
    const context = projectContext(s, target.projectId)
    await this.capabilities.require(ProjectAccessRuntimeCapability).assertEdit(context)
      .catch(() => { throw new ReviewError('pipeline_project_unavailable') })
    const saved = await this.capabilities.require(ProjectPipelineCatalogRuntimeCapability).binding(context, target.bindingId)
      .catch(() => { throw new ReviewError('pipeline_binding_unavailable') })
    const binding = saved.configuration.binding
    const parameters = pipelineParametersSchema.parse(binding.parameters)
    const pair = (slot: string) => {
      const selected = binding.executorBindings?.[slot]
      if (selected?.kind !== 'assistant' || !selected.selectionKey || !selected.appointmentId)
        throw new ReviewError('pipeline_assistant_required')
      return { id: selected.selectionKey, appointmentId: selected.appointmentId }
    }
    let canonical
    const version = saved.configuration.template.version
    if (version !== '1.1.0') throw new ReviewError('pipeline_configuration_mismatch')
    const suffix = mode === 'confirm' ? '' : '-' + mode
    if (source === 'github' && binding.templateRef === `code-review.pull-request-light${suffix}@${version}`) {
      canonical = lightweightReviewPipelineConfiguration(pair('correctness'), parameters)
    } else {
      if (binding.templateRef !== (source === 'github' ? `code-review.pull-request${suffix}@${version}` : `code-review.local-git@${version}`))
        throw new ReviewError('pipeline_configuration_mismatch')
      const assistants = { correctness: pair('correctness'), security: pair('security'), verifier: pair('verifier') }
      canonical = (source === 'github' ? reviewPipelineConfiguration : localReviewPipelineConfiguration)(assistants, parameters)
    }
    if (digest(saved.configuration) !== digest(repositoryPipelineConfiguration(canonical, mode))) throw new ReviewError('pipeline_configuration_mismatch')
    return saved
  }
}
