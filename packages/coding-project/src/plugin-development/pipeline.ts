import { projectPipelineConfigurationDeclarationSchema, projectPipelineConfigurationFormSchema, projectPluginDeploymentRefs as host,
  type ProjectPipelineExtensionDescriptor, type ProjectPipelineConfigurationForm } from '@xpert-ai/contracts'
import { refs } from '../file-delivery/contracts'
import { label } from '../constants'

export const PLUGIN_TEMPLATE = 'loopfactory.xpert-plugin@1.0.0'
export const pluginRefs = {
  freeze: 'loopfactory.plugin-freeze@1', plan: 'loopfactory.plugin-plan@1',
  host: 'loopfactory.plugin-host-route@1', approval: 'loopfactory.plugin-approval@1',
  git: 'loopfactory.plugin-git-route@1', npm: 'loopfactory.plugin-npm-route@1',
  push: 'loopfactory.plugin-git@1', publish: 'loopfactory.plugin-npm@1',
  publication: 'loopfactory.plugin-publication@1'
} as const
const one = (schemaRef: string) => ({ schemaRef, cardinality: 'one' as const })
const output = (nodeKey: string, port: string) => ({ from: 'node_output', nodeKey, port })
const plan = output('freeze', 'plan')
const request = output('freeze', 'request')
const channel = ['git', 'npm'] as const
const service = (key: string, title: string, operationRef: string, inputBindings: object, outputPorts: object) => ({
  key, label: title, kind: 'work', laneKey: 'system', stageKey: 'plugin', executorSlot: 'service',
  operationRef, completionRef: 'platform.output-validated@1', inputBindings, outputPorts
})
const route = (key: 'host' | 'git' | 'npm') => ({
  key: key + '-route', kind: 'router', stageKey: 'plugin', policyRef: pluginRefs[key],
  outcomes: ['run', 'skip'], unmatched: 'block', inputBindings: { plan }
})
const approval = (key: string, title: string, inputs: object) => ({
  key, kind: 'human_gate', label: title, stageKey: 'plugin', laneKey: 'publisher',
  policyRef: pluginRefs.approval, candidateRoleKey: 'publisher', outcomes: ['approve', 'rework'],
  outcomeLabels: { approve: key === 'host-test' ? '确认实测通过' : '批准此版本与目标', rework: '退回修改' },
  inputBindings: { plan, ...inputs }, outputPorts: { decision: 'platform.human-decision@1' }
})

export function pluginConfiguration(base: ReturnType<typeof projectPipelineConfigurationDeclarationSchema.parse>) {
  const t = base.template
  if (t.executionAuthority !== 'platform') throw new Error('PLUGIN_PLATFORM_REQUIRED')
  const reviewed = { candidate: output('implementation', 'candidate'), verification: output('verify', 'verification'),
    review: output('review-verify', 'findings') }
  return projectPipelineConfigurationDeclarationSchema.parse({
    ...base,
    template: { ...t, key: 'loopfactory.xpert-plugin', version: '1.0.0', title: 'Xpert插件开发',
      roles: [...t.roles, { key: 'publisher', allowedKinds: ['human'] }, { key: 'installer', allowedKinds: ['service'] }],
      lanes: [...t.lanes, { key: 'publisher', roleKey: 'publisher', label: '项目负责人', order: t.lanes.length },
        { key: 'installer', roleKey: 'installer', label: '平台安装服务', order: t.lanes.length + 1 }],
      stages: [...t.stages.slice(0, -1), { key: 'plugin', label: '插件安装、实测与发布', order: 3 },
        { ...t.stages[t.stages.length - 1], order: 4 }],
      nodes: [
        ...t.nodes.map(n => n.key === 'readiness' ? { ...n, stageKey: 'plugin' } : n),
        service('freeze', '登记已审查的插件安装包', pluginRefs.freeze, reviewed, { plan: pluginRefs.plan, request: host.request }),
        route('host'), approval('approval', '审批当前宿主安装包', { request }),
        { ...service('installation', '授权并安装到当前宿主', host.operation,
          { request, approval: output('approval', 'decision') }, { deployment: host.receipt }),
          laneKey: 'installer', executorSlot: 'installer' },
        approval('host-test', '用已安装插件的助手实测并核对工具回执', { installation: output('installation', 'deployment') }),
        ...channel.flatMap(key => [
          route(key), approval(key + '-approval', key === 'git' ? '审批 Git 源码发布' : '审批 npm 包发布', { request }),
          service(key, key === 'git' ? '发布已审核的源码分支' : '发布固定 npm 安装包',
            key === 'git' ? pluginRefs.push : pluginRefs.publish,
            { plan, approval: output(key + '-approval', 'decision') }, { publication: pluginRefs.publication })
        ])
      ],
      edges: [
        ...t.edges.filter(e => e.from !== 'readiness' || e.to !== 'deliver'),
        { from: 'readiness', to: 'freeze', outcome: 'deliver' }, { from: 'freeze', to: 'host-route' },
        { from: 'host-route', outcome: 'run', to: 'approval' }, { from: 'host-route', outcome: 'skip', to: 'git-route' },
        { from: 'approval', outcome: 'approve', to: 'installation' }, { from: 'approval', outcome: 'rework', to: 'rework' },
        { from: 'installation', to: 'host-test' }, { from: 'host-test', outcome: 'approve', to: 'git-route' },
        { from: 'host-test', outcome: 'rework', to: 'rework' },
        ...channel.flatMap(key => {
          const to = key === 'git' ? 'npm-route' : 'deliver'
          return [{ from: key + '-route', outcome: 'run', to: key + '-approval' },
            { from: key + '-route', outcome: 'skip', to },
            { from: key + '-approval', outcome: 'approve', to: key },
            { from: key + '-approval', outcome: 'rework', to: 'rework' }, { from: key, to }]
        })
      ]
    },
    binding: { ...base.binding, templateRef: PLUGIN_TEMPLATE,
      roleBindings: { publisher: { kind: 'human', selectionKey: 'coding_project.project_managers' } },
      executorBindings: { ...base.binding.executorBindings,
        installer: { kind: 'service', roleKey: 'installer', selectionKey: 'platform.plugin-deployment' } },
      parameters: { ...base.binding.parameters, hostMode: 'install', allowRestart: false, publishTo: [] } }
  })
}

export function pluginForm(base: ProjectPipelineConfigurationForm) {
  return projectPipelineConfigurationFormSchema.parse({ ...base, templateRef: PLUGIN_TEMPLATE,
    description: label('Verify an Xpert plugin, approve host installation and test the installed Assistant. Publishing is optional.',
      '独立验证插件，审批宿主安装并用真实助手验收。Git 和 npm 发布均可选。'),
    parameters: [...base.parameters,
      { key: 'hostMode', type: 'choice', label: label('Host acceptance', '宿主验收'), options: [
        { value: 'install', label: label('Install new plugin', '只安装新插件') },
        { value: 'replace', label: label('Allow replacement', '允许更新已安装插件') },
        { value: 'local', label: label('Local delivery only', '仅本地交付') }
      ] },
      { key: 'allowRestart', type: 'boolean', label: label('Allow host restart after approval', '授权后允许宿主重启') },
      { key: 'publishTo', type: 'multi_choice', minItems: 0, label: label('Optional publishing', '可选发布'),
        description: label('Leave empty for no publication. Each channel requires a project destination and separate approval.',
          '留空不发布。每个渠道均须配置项目目标并单独审批。仅本地交付时请留空。'),
        options: [{ value: 'git', label: label('Git branch', 'Git 分支') }, { value: 'npm', label: label('npm registry', 'npm 仓库') }] }
    ]
  })
}
export const pluginDescriptors: ProjectPipelineExtensionDescriptor[] = [
  { kind: 'schema', ref: pluginRefs.plan }, { kind: 'schema', ref: pluginRefs.publication },
  { kind: 'operation', ref: pluginRefs.freeze, effects: 'isolated_write', idempotency: 'keyed_receipt', requiredCapabilities: [],
    inputs: { candidate: one(refs.candidateSchema), verification: one(refs.verificationSchema), review: one(refs.findings) },
    outputs: { plan: pluginRefs.plan, request: host.request } },
  ...[pluginRefs.host, pluginRefs.git, pluginRefs.npm].map(ref => ({ kind: 'policy' as const, ref, outcomes: ['run', 'skip'] })),
  { kind: 'policy', ref: pluginRefs.approval, outcomes: ['approve', 'rework'] },
  ...[pluginRefs.push, pluginRefs.publish].map(ref => ({ kind: 'operation' as const, ref, effects: 'external_write' as const,
    idempotency: 'keyed_receipt' as const, retry: 'after_confirmed_failure' as const, requiredCapabilities: [],
    inputs: { plan: one(pluginRefs.plan), approval: one('platform.human-decision@1') }, outputs: { publication: pluginRefs.publication } }))
]
