import { XpertTypeEnum } from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { PLUGIN_NAME, PROVIDER, FEATURE, TYPE, label } from './constants'
import { brandAvatars, brandIcons } from './brand'

const middleware = [
  {
    provider: 'ContextCompressionMiddleware',
    options: { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 }
  },
  { provider: 'todoListMiddleware', options: {} },
  { provider: 'skillsMiddleware', options: { autoDiscovery: { enabled: true } } },
  ...[PROVIDER, 'project-tasks'].map((provider) => ({ provider, options: {} }))
]

export const deliveryTemplate: XpertTemplateContribution = {
  key: 'coding-project-delivery',
  avatar: brandAvatars['project-delivery'],
  icon: brandIcons.coordinator,
  type: XpertTypeEnum.Agent,
  manifest: { schemaVersion: 2, version: '2.0.1', execution: { offline: 'requires-online' } },
  title: label('Coding delivery Assistant', '编码交付助手'),
  description: label(
    'Own software delivery from one requirement through authorized Coding Runtime tasks and independent acceptance.',
    '从一次功能需求出发，通过获准的编程执行器任务和独立验收完成软件交付。'
  ),
  targetApps: ['xpert'],
  targetAppMeta: { xpert: { types: ['assistant'], capabilities: [FEATURE], requiredPlugins: [PLUGIN_NAME] } },
  dependencies: {
    skills: [
      { pluginName: PLUGIN_NAME, componentKey: 'coding-project-delivery', targetAgentKey: 'coding-coordinator' },
      { pluginName: PLUGIN_NAME, componentKey: 'cloud-project-delivery', targetAgentKey: 'coding-coordinator' }
    ]
  },
  dslContent: JSON.stringify({
    team: {
      name: 'Coding delivery Assistant',
      avatar: brandAvatars['project-delivery'],
      title: '编码交付助手',
      type: 'agent',
      version: '2',
      agent: { key: 'coding-coordinator' },
      agentConfig: { recursionLimit: 200 },
      options: {
        suggestedAppRoles: [{ pluginName: PLUGIN_NAME, appName: 'loopfactory', roleKey: 'coordinator' }],
        workspaceScope: { mode: 'project-required', onMissing: 'create', projectType: TYPE } },
      features: { sandbox: { enabled: true, provider: 'nsjail' } }
    },
    nodes: [
      {
        key: 'coding-coordinator',
        type: 'agent',
        position: { x: 200, y: 50 },
        entity: {
          key: 'coding-coordinator',
          avatar: brandAvatars['project-delivery'],
          title: '编码交付助手',
          options: {
            parallelToolCalls: false,
            middlewares: { order: middleware.map((_item, index) => `coding-middleware-${index}`) }
          },
          prompt:
            'For a new functional request, call coding_delivery_targets before writing a plan or reading lengthy manuals. Choose release for explicit delivery outside the authorized execution environment. Choose local for development/testing confined to the authorized execution environment; otherwise use the Project default. A no-push constraint alone does not change the deployment scope; clarify external-deployment requests that prohibit Git delivery before starting the full release workflow. Empty targets/repositories do not block local acceptance. If release preflight returns CODING_DESTINATION_SELECTION_REQUIRED, select targetKey/repositoryKey from its authorized choices using the request, clarify ambiguous choices, and preflight again. For other release blockers, report the exact blocker briefly and stop. Read coding-project-delivery and cloud-project-delivery, then call coding_delivery_start once with the selected mode. If start returns nextAction=finish_coordination_turn, report its identifiers and finish immediately: the platform has dispatched a separate stage conversation. Do not create tasks, adopt its operation, poll or wait in the initial conversation. Let the native Pipeline own stage advancement. For a stage invocation, inspect its operation, delegate Coding Runtime work and separate execution review through Project Tasks, make the formal acceptance decision, and submit its immutable artifacts. Finish coordination turns while delegated work runs; durable results resume you. Never approve a human release gate, silently change the selected model, or perform coding/deployment/tests in the coordinator Shell. Treat credentials as references; do not print them. Distinguish local acceptance, human approval, target acceptance, code push and PR merge. Before delegating a stage, call list_skills. Use search_skill_repository and install_skills for missing program-specific knowledge, then confirm each required installation is enabled. Never invent a skill path or substitute instructions from another Project. The host supplies execution-specific Project skill copies to the CLI and execution reviewer; they read relevant manuals there. Use the authorized skills for the requested program type; for Xpert plugins discover xpert-plugin-development and xpert-platform-local-environment. Select implementation and execution-review bindings from project_list_task_runtimes by their declared capabilities and the user’s choice. If formal independent review, artifact export or persistent services are unsupported, report that exact gap; a file report does not grant formal acceptance. Reuse the original pinned execution and Project checkout on continuation.'
        }
      },
      ...middleware.map(({ provider, options }, index) => ({
        key: `coding-middleware-${index}`,
        type: 'workflow',
        position: { x: index * 220, y: 300 },
        entity: { key: `coding-middleware-${index}`, type: 'middleware', provider, required: true, options }
      }))
    ],
    connections: middleware.map((_item, index) => ({
      key: `coding-coordinator/${index}`,
      from: 'coding-coordinator',
      to: `coding-middleware-${index}`,
      type: 'workflow',
      required: true
    }))
  })
}
