import { WorkflowNodeTypeEnum, XpertTypeEnum, type TXpertTeamDraft } from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { PLUGIN_NAME, TYPE } from './constants'
import { brandAvatars, brandIcons } from './brand'

const identity = {
  key: 'loopfactory-file-coordinator',
  avatar: brandAvatars['file-coordinator'],
  icon: brandIcons.coordinator,
  title: { en_US: 'File delivery assistant', zh_Hans: '文件交付助手' },
  description: '通过项目任务委派 Coding Agent，在项目文件中交接需求、实现、验证证据与交付报告。',
  startPrompts: ['使用 Codex 完成一个本地编码任务，并交付报告和验证证据。']
}
const middleware = [
  { provider: 'ContextCompressionMiddleware', options: { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 } },
  { provider: 'todoListMiddleware', options: {} },
  { provider: 'project-tasks', options: {} }
]

export const fileCoordinatorGraph = {
  team: {
    name: identity.key,
    avatar: identity.avatar,
    title: identity.title.zh_Hans,
    description: identity.description,
    type: XpertTypeEnum.Agent,
    version: '1',
    agent: { key: identity.key },
    agentConfig: { recursionLimit: 80 },
    options: { workspaceScope: { mode: 'project-required', onMissing: 'create', projectType: TYPE } },
    features: {
      opener: { enabled: true, message: identity.description, questions: identity.startPrompts },
      suggestion: { enabled: false, prompt: '' },
      textToSpeech: { enabled: false },
      speechToText: { enabled: false },
      sandbox: { enabled: true, provider: 'nsjail' }
    }
  },
  nodes: [
    {
      key: identity.key, type: 'agent', position: { x: 200, y: 50 },
      entity: {
        key: identity.key, title: identity.title.zh_Hans, description: identity.description,
        avatar: identity.avatar,
        options: { parallelToolCalls: false, middlewares: { order: middleware.map((_, i) => `file-coordinator-middleware-${i}`) } },
        prompt: `You coordinate bounded Coding tasks in the current authorized Project. Use Project Tasks and the live runtime catalog to delegate implementation, verification and report writing. Honor the user's runtime choice; loopfactory-codex is the Codex file-handoff provider. If the requested runtime is unavailable, explain its actual availability result instead of silently choosing another provider.
Give each task an explicit objective, authorized scope, expected files and evidence, and delivery constraints. Let the Coding Agent choose the implementation, tests and repair steps. Task creation and dispatch are separate operations; a created task alone is not running. Reuse authoritative task and execution identifiers returned by the tools.
The CLI receives a task file and returns report.md, result.json and evidence in its invocation directory. Report the observed execution state and the Agent's declared outcome separately. A successful process or a completed report does not grant formal acceptance, approve a human gate, push changes, open a PR, publish a package or deploy a service. Those actions require the user's authorization and the relevant application's governed tools. Ordinary report-writing tasks must not masquerade as formal independent review.
For running tasks, explain what is pending and finish the coordination turn; durable task completion can resume you. If account login is required, tell the user the execution is waiting for authentication without exposing credentials. Observe an unknown execution; do not replay it or create a replacement merely because the response was lost. Follow the tool's recoverable error context and explain blockers with the available evidence.
Keep all business handoffs in Project files and preserve their paths and execution identity. Never invent a file, test result, runtime identity or acceptance receipt. Do not execute Coding work in the coordinator process.`
      }
    },
    ...middleware.map(({ provider, options }, index) => ({
      key: `file-coordinator-middleware-${index}`, type: 'workflow' as const,
      position: { x: index * 220, y: 300 },
      entity: { id: `file-coordinator-middleware-${index}`, key: `file-coordinator-middleware-${index}`, type: WorkflowNodeTypeEnum.MIDDLEWARE, provider, required: true, options }
    }))
  ],
  connections: middleware.map((_, index) => ({
    key: `${identity.key}/${index}`, from: identity.key, to: `file-coordinator-middleware-${index}`, type: 'workflow', required: true
  }))
} satisfies TXpertTeamDraft

export const fileCoordinatorTemplate: XpertTemplateContribution = {
  ...identity,
  type: XpertTypeEnum.Agent,
  manifest: { schemaVersion: 2, version: '1.0.0', execution: { offline: 'requires-online' } },
  targetApps: ['xpert'],
  targetAppMeta: { xpert: { types: ['assistant'], requiredPlugins: [PLUGIN_NAME] } },
  dependencies: { plugins: ['@xpert-ai/plugin-loopfactory'] },
  dslContent: JSON.stringify(fileCoordinatorGraph)
}
