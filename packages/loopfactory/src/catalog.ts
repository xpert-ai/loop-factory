import { codingSop, codingTargets, reviewPr, reviewLocal, software } from './project-creation.js'
import { scenarioTemplates, packageSop, packageTarget } from './project-sops.js'
import { Inject, Injectable } from '@nestjs/common'
import { inspectSetup } from './preflight.js'
import type { ProjectPipelineCatalog } from '@xpert-ai/contracts'
import {
  ProjectAccessRuntimeCapability, ProjectPipelineCatalogRuntimeCapability, ProjectPipelinesRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityReader, type ProjectPipelineContext, type ProjectPipelinesApi, type ProjectAccessActor
} from '@xpert-ai/plugin-sdk'

// Product names map to exact scenario-owned definitions; they never replace persisted template identities.
export const sops = [
  { key: reviewPr.sopKey, contributionKey: reviewPr.targets[0].contributionKey, title: 'PR 代码审查', plugin: '@xpert-ai/plugin-loopfactory',
    refs: reviewPr.targets.map(target => target.templateRef),
    requirements: ['固定 base/head', '已发布审查角色', 'GitHub 访问', '评论前人工确认或明确仓库策略'], status: 'scenario-adapter' },
  { key: reviewLocal.sopKey, contributionKey: reviewLocal.targets[0].contributionKey, title: '本地 Git 审查', plugin: '@xpert-ai/plugin-loopfactory',
    refs: reviewLocal.targets.map(target => target.templateRef), requirements: ['固定本地快照', '已发布审查角色', '归档确认'], status: 'scenario-adapter' },
  { key: software.sopKey, contributionKey: software.targets[0].contributionKey, title: '软件交付', plugin: '@xpert-ai/plugin-loopfactory',
    refs: software.targets.map(target => target.templateRef),
    requirements: ['交付角色与集成', 'CI、合并和发布策略'], status: 'scenario-adapter' },
  { key: codingSop, contributionKey: codingTargets[0].contributionKey, title: '编码项目交付', plugin: '@xpert-ai/plugin-loopfactory',
    refs: codingTargets.map(target => target.templateRef),
    requirements: ['获准的编程与独立执行评审 Runtime', '独立执行评审及正式接受', '发布模式保留人工批准'], status: 'scenario-adapter' },
  { key: 'loopfactory.feature-pr@1', component: 'feature-pr', title: '文件交接：需求到 PR', plugin: '@xpert-ai/plugin-loopfactory',
    refs: ['agent-plugin:loopfactory-standard-sops:feature-pr@1.1.1'],
    requirements: ['已导入标准 SOP 文件包', '独立实现、验证与审查', '项目负责人明确批准本次 PR', 'GitHub/CI 能力与凭据；远端闭环尚未验收'], status: 'declarative-template' },
  { key: 'loopfactory.bugfix@1', component: 'bugfix', title: '文件交接：缺陷修复到 PR', plugin: '@xpert-ai/plugin-loopfactory',
    refs: ['agent-plugin:loopfactory-standard-sops:bugfix@1.0.1'],
    requirements: ['原始基线上的失败证据', '同一用例修复前后对照和独立回归验证', '独立审查与人工批准', 'GitHub/CI 能力与凭据；远端闭环尚未验收'], status: 'declarative-template' },
  { key: 'loopfactory.design@1', component: 'design', title: '文件交接：方案评审与冻结', plugin: '@xpert-ai/plugin-loopfactory',
    refs: ['agent-plugin:loopfactory-standard-sops:design@1.0.1'],
    requirements: ['明确需求和验收标准', '独立评审可行性与风险', '项目负责人批准指定版本', '冻结回执仅覆盖方案文档'], status: 'declarative-template' },
  { key: 'loopfactory.frontend@1', component: 'frontend', title: '文件交接：前端预览到 PR', plugin: '@xpert-ai/plugin-loopfactory',
    refs: ['agent-plugin:loopfactory-standard-sops:frontend@1.0.1'],
    requirements: ['指定版本的可访问预览', '独立浏览器交互、视觉、无障碍与回归检查', '人工预览确认并授权 PR', 'GitHub/CI 能力与凭据'], status: 'declarative-template' },
  { key: 'loopfactory.release@1', component: 'release', title: '文件交接：发布与安装', plugin: '@xpert-ai/plugin-loopfactory',
    refs: ['agent-plugin:loopfactory-standard-sops:release@1.0.1'],
    requirements: ['固定候选包及上游验收结论', '明确外部目标、覆盖和重启权限', '人工批准及获准交付工具', '独立目标验收和真实交付回执'], status: 'declarative-template' },
  { key: packageSop, contributionKey: packageTarget.contributionKey, title: '文件交接：本地软件包', plugin: '@xpert-ai/plugin-loopfactory',
    refs: [packageTarget.templateRef], requirements: ['已验收 Coding Runtime', '六个独立角色助手', 'Agent 验证报告与软件包', '不等同平台正式接受'], status: 'scenario-adapter' }
] as const

export function projectSops(catalog: ProjectPipelineCatalog) {
  return sops.map(sop => {
    const templates = scenarioTemplates(catalog, sop).map(item => ({
      contributionKey: item.contributionKey, templateRef: item.configuration.binding.templateRef,
      title: item.configuration.template.title, version: item.configuration.template.version,
      form: item.form ?? null
    }))
    return { ...sop, templates, availability: templates.length ? 'in-project-catalog' : 'not-in-project-catalog',
      readiness: 'not-verified', canConfigure: catalog.canManage && catalog.commandCapability?.allowed !== false && templates.some(item => Boolean(item.form)) }
  })
}

@Injectable()
export class LoopFactoryCatalog {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly capabilities: RuntimeCapabilityReader) {}
  async projects(actor: ProjectAccessActor) {
    return this.capabilities.require(ProjectAccessRuntimeCapability).listReadable({ actor })
  }
  async catalog(context: ProjectPipelineContext) {
    const readable = await this.capabilities.require(ProjectAccessRuntimeCapability).listReadable({ actor: context.actor, projectIds: [context.projectId] })
    if (!readable.some(project => project.projectId === context.projectId)) throw new Error('Project is not readable in the current actor scope')
    const catalog = await this.capabilities.require(ProjectPipelineCatalogRuntimeCapability).list(context, { protocol: 3 })
    return { project: readable.find(project => project.projectId === context.projectId),
      scope: 'current-project', sops: projectSops(catalog),
      note: 'Catalog status describes implementation availability, not formal acceptance. package-local has no platform formal-accept prerequisite. Catalog presence checks configuration discovery only. Runtime, model, credentials, source access and execution acceptance remain unverified. A missing entry does not establish whether its plugin is installed.' }
  }
  async runs(context: ProjectPipelineContext, after?: string): ReturnType<ProjectPipelinesApi['list']> {
    const readable = await this.capabilities.require(ProjectAccessRuntimeCapability).listReadable({ actor: context.actor, projectIds: [context.projectId] })
    if (!readable.some(project => project.projectId === context.projectId)) throw new Error('Project is not readable in the current actor scope')
    return this.capabilities.require(ProjectPipelinesRuntimeCapability).list(context, { after, limit: 20 })
  }
  async preflight(context: ProjectPipelineContext, input: { sopKey: string; bindingId?: string }) {
    const sop = sops.find(item => item.key === input.sopKey)
    if (!sop) throw new Error('sop_not_found')
    const readable = await this.capabilities.require(ProjectAccessRuntimeCapability).listReadable({ actor: context.actor, projectIds: [context.projectId] })
    if (!readable.some(project => project.projectId === context.projectId && !project.archived)) throw new Error('Project is not readable or is archived')
    const catalog = await this.capabilities.require(ProjectPipelineCatalogRuntimeCapability).list(context, { protocol: 3 })
    return inspectSetup(this.capabilities, context, catalog, sop, input.bindingId)
  }
}
