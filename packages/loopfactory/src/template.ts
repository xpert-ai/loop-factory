import { WorkflowNodeTypeEnum, XpertTypeEnum, type TXpertTeamDraft } from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { PROVIDER } from './middleware.js'
import { brandAvatars, brandIcons } from './brand.js'

const identity = { key: 'loopfactory-assistant', title: { en_US: 'Coding workbench', zh_Hans: '编程工作台' },
  avatar: brandAvatars.factory, icon: brandIcons.factory,
  description: '选择授权项目，查看 Coding SOP 与原生流水线的真实运行状态。',
  startPrompts: ['我有哪些可访问的编程项目？', '比较当前项目的代码审查与软件交付流程。'] }
const middleware = [
  { provider: 'ContextCompressionMiddleware', options: { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 } },
  { provider: 'todoListMiddleware', options: {} }, { provider: PROVIDER, options: {} },
  { provider: 'loopfactory_runtimes-account-management', options: {} }
]
export const graph = {
  team: {
    name: identity.key, title: identity.title.zh_Hans, description: identity.description, version: '2', type: XpertTypeEnum.Agent,
    avatar: identity.avatar,
    agent: { key: identity.key }, agentConfig: { recursionLimit: 60 },
    options: { workspaceScope: { mode: 'project-preferred' } },
    features: { opener: { enabled: true, message: identity.description, questions: identity.startPrompts },
      suggestion: { enabled: false, prompt: '' }, textToSpeech: { enabled: false }, speechToText: { enabled: false } }
  },
  nodes: [{ key: identity.key, type: 'agent', position: { x: 200, y: 60 }, entity: {
    key: identity.key, title: identity.title.zh_Hans, description: identity.description,
    avatar: identity.avatar,
    options: { middlewares: { order: middleware.map((_, i) => `loopfactory-middleware-${i}`) } },
    prompt: `Help users select a Coding SOP in an authorized Project and understand its current native Pipeline runs. Use the live tools for scope, exact template references and observations. Explain requirements and missing facts in the user's language. SOP modules own execution and the platform owns scheduling; this entry is read-only. Guide users to the matching scenario Assistant and the Project's native Pipeline view for configuration and execution.
Use loopfactory_preflight to inspect actual saved binding choices, published roles and account configuration before giving setup instructions. Never fabricate a bindingId or treat a missing parsed attachment as missing pipeline configuration. Catalog presence proves discovery only. Distinguish permission, configuration, model/CLI login, repository access, environment readiness, observed execution and business acceptance. not-in-project-catalog does not prove that a plugin is uninstalled. Never present pending-acceptance SOPs as runnable, assume an unavailable execution environment or weaken review/approval/publish semantics. Use exact host run states and identifiers, paginate when needed, and preserve uncertainty for unavailable evidence. No tool here starts, accepts, cancels or publishes work. Explain that boundary when asked to act and direct the user to the appropriate governed scene.`
  } }, ...middleware.map(({ provider, options }, i) => ({ key: `loopfactory-middleware-${i}`, type: 'workflow' as const,
    position: { x: i * 220, y: 300 }, entity: { id: `loopfactory-middleware-${i}`, key: `loopfactory-middleware-${i}`,
      type: WorkflowNodeTypeEnum.MIDDLEWARE, provider, options, required: true } }))],
  connections: middleware.map((_, i) => ({ key: `${identity.key}/${i}`, from: identity.key, to: `loopfactory-middleware-${i}`, type: 'workflow' as const, required: true }))
} satisfies TXpertTeamDraft

export const template: XpertTemplateContribution = { ...identity, type: XpertTypeEnum.Agent,
  manifest: { schemaVersion: 2, version: '2.0.0', execution: { offline: 'requires-online' } },
  targetApps: ['xpert'], targetAppMeta: { xpert: { types: ['assistant'], requiredPlugins: ['@xpert-ai/plugin-loopfactory'] } },
  dslContent: JSON.stringify(graph) }
