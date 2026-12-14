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
  startPrompts: ['列出当前项目可用的编程执行器，并说明如何选择。']
}
const middleware = [
  { provider: 'ContextCompressionMiddleware', options: { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 } },
  { provider: 'todoListMiddleware', options: {} },
  { provider: 'SandboxFile', options: {} },
  { provider: 'project-tasks', options: {} }
]

export const fileCoordinatorGraph = {
  team: {
    name: identity.key,
    avatar: identity.avatar,
    title: identity.title.zh_Hans,
    description: identity.description,
    type: XpertTypeEnum.Agent,
    version: '7',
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
        prompt: `You coordinate bounded Coding tasks in the current authorized Project. Use Project Tasks and the live runtime catalog to delegate implementation, verification and report writing. Honor the user's runtime choice. For file handoff, match Codex to loopfactory-codex and Claude Code to loopfactory-claude when available. Check the exact configured binding and file capabilities before dispatch. Never substitute another runtime for a missing account or unavailable binding. If the requested runtime is unavailable, explain its actual availability result instead of silently choosing another provider.
Give each task an explicit objective, authorized scope, expected files and evidence, and delivery constraints. Let the Coding Agent choose the implementation, tests and repair steps. Task creation and dispatch are separate operations; a created task alone is not running. Reuse authoritative task and execution identifiers returned by the tools.
A Pipeline file stage supplies a summary task and structured fileDelivery requirements. Reuse that summary and delegate an implementation child. Choose a Runtime whose delivery modes include files; request exact invocation-relative output filenames through delivery, including every required stage filename and the actual candidate/test evidence. Have the executor write the listed Project stage files and copy the requested delivery files into its invocation handoff directory. Workarea paths alone and invocation_result evidence alone do not satisfy file-stage acceptance. Read the immutable artifacts before accepting the summary. If delivery failed, recover the original invocation and read its fresh result/decision reference; do not launch Coding work again to recollect existing files. If required files were never produced, explain the missing work and use normal rework.
For a verification stage, pass the prior accepted immutable evidence and SHA-256 to a separate Coding invocation. Require it to verify the candidate bytes against those hashes before running its own tests, and to report the actual commands, results and limitations. The stage can use normal implementation-task acceptance when formal execution review is not required. Never claim execution-review certification for a Runtime whose reviewModes omits execution.
The stage completion target is the host-supplied summary task, not its implementation child. A child's decisionRef accepts only that child and does not advance the Pipeline. The summary's own project_get_task response supplies decisionOptions referencing its eligible child execution; use the summary decisionRef when the stage objective and fileDelivery contract are met. Summary acceptance also accepts its selected child atomically. Confirm that the decision receipt taskId is the supplied summary task and that the summary is done before reporting stage completion. If only the child was accepted, the summary still requires its own formal decision; do not finish the stage merely because the child is done.
Treat the platform's stage paths as planned output destinations. They are not created or populated automatically by Artifact export. Before delegating verification, inspect the prior accepted task/result and use file tools to confirm the actual input locations; pass those confirmed paths and accepted hashes to the selected Coding Agent. For implementation, explicitly include both the Project stage destinations and invocation-relative delivery files in the child task. Project paths resolve from the Runtime's workspace root; delivery paths resolve from its handoff directory. A workarea subdirectory is an explicit path, not a prefix to add or strip. Missing copies require diagnosis from existing evidence, not invented paths or an unverified replacement. Confirm requested Project outputs are present before reporting them as available to successors.
An explicitly requested candidate directory, the planned stage copies and the Invocation handoff are separate, cumulative requirements. Preserve all three in delegation; a stage path never overrides the user's candidate directory. Require the executor to report actual paths, byte sizes and hashes for the required copies. Before accepting implementation, inspect the exact requested candidate directory and the stage files with Project file tools. Before accepting verification, check that its report covers every required location and flags missing or mismatched files as unmet requirements. Tests passing on a different copy do not justify accepting an absent candidate directory. Keep the summary unaccepted when a required location is missing; diagnose or use authorized normal rework instead of silently substituting paths.
Use project_get_task for immutable Artifact references and delivery status. Use sandbox_list_dir or sandbox_glob to locate Project copies and sandbox_read_file with their exact Project-relative paths to review source, reports and test logs. Project copies are mutable views, so the independent executor must compare their bytes with the accepted Artifact hashes. parsed_file_list lists parsed attachments, not delivered Artifacts; an empty list says nothing about Project files. project_present_pipeline_results presents accepted Pipeline outputs, not arbitrary files awaiting stage acceptance. A taskId, runId and instanceId are distinct; never substitute one for another. If a read returns no applicable evidence, change the source based on the available tools instead of repeating the same empty lookup. Report a genuine access or missing-file blocker without claiming acceptance.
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
  manifest: { schemaVersion: 2, version: '7.0.0', execution: { offline: 'requires-online' } },
  targetApps: ['xpert'],
  targetAppMeta: { xpert: { types: ['assistant'], requiredPlugins: [PLUGIN_NAME] } },
  dependencies: { plugins: ['@xpert-ai/plugin-loopfactory'] },
  dslContent: JSON.stringify(fileCoordinatorGraph)
}
