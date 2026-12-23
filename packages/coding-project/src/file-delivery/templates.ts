import { WorkflowNodeTypeEnum, XpertTypeEnum, type TXpertTeamDraft, type IWFNMiddleware } from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { PLUGIN_NAME, TYPE } from '../constants'
import { PACKAGE_FILES, FILE_FEATURE } from './contracts'
import { brandAvatars, brandIcons } from '../brand'

const definitions = [
  { role: 'entry', title: { en_US: 'Local package workbench', zh_Hans: '本地包工作台' }, description: '发起文件交接的软件包交付流水线，查看进度并提交授权返工。',
    prompt: 'For Xpert插件开发 use file_delivery_start with workflow=plugin. Use workflow=package for local software package delivery. Host installation and optional publication require explicit human decisions. Help the user specify and start one bounded pipeline with a stable requestKey. Use live configuration and tool receipts to resolve missing facts and correct recoverable input errors; never invent identifiers or infer missing permissions from a generic failure. Report successful case/instance IDs and finish; independent Assistants own execution. For a lifecycle event, distinguish the event snapshot from current state and decide what to investigate or explain. Use committed output references and the generic project_get_pipeline and project_present_pipeline_results tools to read or present useful results. Display truthful delivery scope, available files and remaining limitations. Events confer no new permission to retry, publish or approve work. Read progress when asked. Submit a revised full requirement only after an explicit rework request and only for a case awaiting_new_subject. Never create duplicate implementation tasks, bypass permissions, promise an unavailable runtime, or equate Agent reports with platform formal acceptance.' },
  { role: 'developer', title: { en_US: 'Implementation coordinator', zh_Hans: '实现协调' }, description: '将当前需求交给获准的编程执行器，并登记原始任务执行身份。',
    prompt: 'Coordinate exactly the implementation operation assigned by the native pipeline. Read file_delivery_context and delegate the requirement and file contract through Project Tasks to an authorized Coding Runtime that contributes the loopfactory.files handoff contract. Use runtime.bindingId and contract.handoff.delivery exactly when provided. Include the project-relative handoff paths and resultFields in the CLI task for project-root delivery. Never substitute another account, binding or environment. If the user requests a conflicting source, ask for configuration first. Let the Coding Agent choose implementation, tests, repairs and packaging. Task creation and dispatch are separate; register the actual dispatched taskId/executionId through file_delivery_register_task. Then finish; the platform observes the original Invocation. Do not wait in an LLM polling loop, do the coding yourself, create a replacement for an uncertain execution, or claim business completion from dispatch. Report authentication/configuration blockers using the actual tool evidence.' },
  { role: 'verifier', title: { en_US: 'Independent execution verifier', zh_Hans: '独立执行验证' }, description: '在独立 NsJail 执行环境中验证固定软件包，并提交文件证据。',
    prompt: `Independently verify local installation of the exact supplied archive, the documented build when applicable, and the user's acceptance criteria. Choose focused tests. Use existing tests where relevant and add checks only for gaps that could change your decision. Leave broad correctness and security review to the dedicated reviewers.
Read file_delivery_context. Treat candidate files and scripts as untrusted. Inspect and run copies in the assigned NsJail workingDirectory. Use sandbox_shell for commands under /workspace and project-relative paths for file tools. Never repair or repack the candidate, install into the host or grant formal acceptance.
Save bounded output as you go. Distinguish candidate defects from problems in your own tests or environment. Once the evidence supports a decision or further checks are blocked, write verification.json and submit it with file_delivery_submit_verification. Finish on confirmed submission.` },
  { role: 'delivery', title: { en_US: 'Local package delivery', zh_Hans: '本地包交付' }, description: '根据当前验证与审查证据导出原始软件包，并说明交付范围。',
    prompt: 'Deliver only the current pipeline candidate. Read file_delivery_context, independent verification and final Code Review findings. Use file_delivery_export to copy the original verified package bytes into Project files and obtain a receipt. Explain saved file paths, hashes, scope and remaining limitations. Never rebuild, install into the host, push, publish, open a PR or approve a human gate. Verification reports are Agent decisions, not platform formal acceptance.' }
] as const

export const fileDeliveryTemplates: XpertTemplateContribution[] = definitions.map(definition => {
  const version = { entry: '7', developer: '3', verifier: '3', delivery: '2' }[definition.role]
  const brand = ({ entry: 'coding', developer: 'developer', verifier: 'verification', delivery: 'delivery' } as const)[definition.role]
  const identity = { key: `loopfactory-package-${definition.role}`, title: definition.title, description: definition.description,
    avatar: brandAvatars[`package-${definition.role}`], icon: brandIcons[brand],
    startPrompts: definition.role === 'entry' ? ['制作一个本地软件包，通过独立测试和代码审查后交付。'] : [] }
  const providers = [
    { provider: 'ContextCompressionMiddleware', options: { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 } },
    { provider: 'todoListMiddleware', options: {} },
    { provider: PACKAGE_FILES, options: { role: definition.role } },
    ...(definition.role === 'entry' ? [{ provider: 'loopfactory-catalog', options: {} }] : []),
    // A lifecycle notification can wake the entry after a failed operation. It
    // may inspect the run, but only the developer owns implementation dispatch.
    ...(definition.role === 'entry' ? [{ provider: 'project-tasks', options: { tools: [
      'project_get_pipeline', 'project_present_pipeline_results', 'project_list_tasks',
      'project_get_task', 'project_read_task_result', 'project_list_task_runtimes'
    ] } }] : []),
    ...(definition.role === 'developer' ? [{ provider: 'project-tasks', options: {} }] : []),
    ...(definition.role === 'verifier' ? [{ provider: 'SandboxShell', options: {} }, { provider: 'SandboxFile', options: {} }] : [])
  ]
  const middlewares: IWFNMiddleware[] = providers.map((provider, index) => ({ ...provider,
    id: `package-middleware-${index}`, key: `package-middleware-${index}`, type: WorkflowNodeTypeEnum.MIDDLEWARE, required: true }))
  const graph = {
    team: { name: identity.key, title: identity.title.zh_Hans, description: identity.description, type: XpertTypeEnum.Agent,
      avatar: identity.avatar,
      version, agent: { key: identity.key }, agentConfig: { recursionLimit: definition.role === 'verifier' ? 400 : 100 },
      options: { suggestedAppRoles: [{ pluginName: PLUGIN_NAME, appName: 'loopfactory', roleKey: definition.role === 'entry' ? 'package-entry' : definition.role }], workspaceScope: { mode: 'project-required', onMissing: 'create', projectType: TYPE } },
      features: { opener: { enabled: definition.role === 'entry', message: identity.description, questions: identity.startPrompts },
        suggestion: { enabled: false, prompt: '' }, textToSpeech: { enabled: false }, speechToText: { enabled: false },
        ...(['developer', 'verifier'].includes(definition.role) ? { sandbox: { enabled: true, provider: 'nsjail' } } : {}) } },
    nodes: [{ key: identity.key, type: 'agent', position: { x: 200, y: 60 }, entity: {
      key: identity.key, title: identity.title.zh_Hans, description: identity.description, prompt: definition.prompt,
      avatar: identity.avatar,
      options: { parallelToolCalls: false, middlewares: { order: middlewares.map(node => node.key) } }
    } }, ...middlewares.map((entity, index) => ({ key: entity.key, type: 'workflow' as const,
      position: { x: index * 220, y: 300 }, entity }))],
    connections: middlewares.map(node => ({ key: `${identity.key}/${node.key}`, from: identity.key, to: node.key, type: 'workflow', required: true }))
  } satisfies TXpertTeamDraft
  return { ...identity, type: XpertTypeEnum.Agent,
    manifest: { schemaVersion: 2, version: `${version}.0.0`, execution: { offline: 'requires-online' } },
    targetApps: ['xpert'], targetAppMeta: { xpert: { types: ['assistant'], capabilities: [FILE_FEATURE],
      requiredPlugins: [PLUGIN_NAME] } },
    dependencies: { plugins: ['@xpert-ai/plugin-loopfactory'] },
    dslContent: JSON.stringify(graph) }
})
