import { Injectable } from '@nestjs/common'
import { projectPipelineConfigurationDeclarationSchema, projectPipelineConfigurationFormSchema,
  type ProjectPipelineExtensionDescriptor } from '@xpert-ai/contracts'
import { ProjectPipelineContributor } from '@xpert-ai/plugin-sdk'
import { TYPE, label } from '../constants'
import { refs, TEMPLATE } from './contracts'

const output = (nodeKey: string, port: string) => ({ from: 'node_output' as const, nodeKey, port })
const one = (schemaRef: string) => ({ schemaRef, cardinality: 'one' as const })
export const fileConfiguration = projectPipelineConfigurationDeclarationSchema.parse({
  schemaVersion: 1,
  template: { key: 'loopfactory.package-local', version: '1.1.0', title: 'LoopFactory · 本地软件包交付',
    executionAuthority: 'platform', projectTypes: [TYPE], subjectResolverRef: refs.subject, topology: { source: 'definition' },
    hostRequirements: { protocol: 1, features: { 'pipeline.core': 1, 'pipeline.managed': 1, 'pipeline.native_model_budget': 1 } },
    roles: [...['developer', 'verifier', 'correctness', 'security', 'review-verifier', 'delivery'].map(key => ({ key, allowedKinds: ['assistant'] })),
      { key: 'system', allowedKinds: ['service'] }],
    lanes: [
      ['developer', '开发协调'], ['system', '文件与执行'], ['verifier', '独立执行验证'],
      ['correctness', '正确性审查'], ['security', '安全审查'], ['review-verifier', '问题复核'], ['delivery', '本地交付']
    ].map(([key, title], order) => ({ key, roleKey: key, label: title, order })),
    stages: [['implementation', '实现与封存'], ['verification', '独立验证'], ['review', '代码审查'], ['delivery', '交付或返工']]
      .map(([key, title], order) => ({ key, label: title, order })),
    nodes: [
      { key: 'implementation', label: '派发实现任务并封存候选', kind: 'work', laneKey: 'developer', stageKey: 'implementation',
        executorSlot: 'developer', operationRef: refs.implementationOperation, completionRef: 'platform.output-validated@1',
        inputBindings: { requirement: { from: 'subject' } },
        outputPorts: { candidate: refs.candidateSchema } },
      { key: 'implementation-outcome', kind: 'router', stageKey: 'implementation', policyRef: refs.implementationOutcome,
        outcomes: ['ready', 'rework'], unmatched: 'block', inputBindings: { candidate: output('implementation', 'candidate') } },
      { key: 'review-input', label: '提供固定审查快照', kind: 'work', laneKey: 'system', stageKey: 'implementation',
        executorSlot: 'service', operationRef: refs.snapshot, completionRef: 'platform.output-validated@1',
        inputBindings: { candidate: output('implementation', 'candidate') }, outputPorts: { snapshot: refs.reviewBundle } },
      { key: 'verify', label: '独立安装与测试', kind: 'work', laneKey: 'verifier', stageKey: 'verification', executorSlot: 'verifier',
        operationRef: refs.verify, completionRef: 'platform.output-validated@1', inputBindings: { candidate: output('implementation', 'candidate') },
        outputPorts: { verification: refs.verificationSchema } },
      { key: 'fork', kind: 'fork', stageKey: 'review' },
      ...(['correctness', 'security'] as const).map(key => ({ key, label: key === 'correctness' ? '审查正确性' : '审查安全性',
        kind: 'work', laneKey: key, stageKey: 'review', executorSlot: key, operationRef: refs[key],
        completionRef: 'platform.output-validated@1', inputBindings: { snapshot: output('review-input', 'snapshot') },
        outputPorts: { findings: refs.findings } })),
      { key: 'join', kind: 'join', stageKey: 'review', join: { mode: 'all_selected', accept: 'completed' } },
      { key: 'review-verify', label: '复核审查结论', kind: 'work', laneKey: 'review-verifier', stageKey: 'review', executorSlot: 'review-verifier',
        operationRef: refs.reviewVerify, completionRef: 'platform.output-validated@1', inputBindings: {
          snapshot: output('review-input', 'snapshot'), candidates: { from: 'collection', items: [output('correctness', 'findings'), output('security', 'findings')] }
        }, outputPorts: { findings: refs.findings } },
      { key: 'readiness', kind: 'router', stageKey: 'delivery', policyRef: refs.readiness, outcomes: ['deliver', 'rework'], unmatched: 'block',
        inputBindings: { candidate: output('implementation', 'candidate'), verification: output('verify', 'verification'), review: output('review-verify', 'findings') } },
      { key: 'deliver', label: '导出已验证软件包', kind: 'work', laneKey: 'delivery', stageKey: 'delivery', executorSlot: 'delivery',
        operationRef: refs.deliver, completionRef: 'platform.output-validated@1', inputBindings: {
          candidate: output('implementation', 'candidate'), verification: output('verify', 'verification'), review: output('review-verify', 'findings')
        }, outputPorts: { delivery: refs.deliverySchema } },
      { key: 'delivered', kind: 'terminal', stageKey: 'delivery', outcome: 'delivered' },
      { key: 'rework', kind: 'terminal', stageKey: 'delivery', outcome: 'rework', disposition: 'await_new_subject' }
    ],
    edges: [
      { from: 'implementation', to: 'implementation-outcome' },
      { from: 'implementation-outcome', to: 'review-input', outcome: 'ready' }, { from: 'implementation-outcome', to: 'rework', outcome: 'rework' },
      { from: 'review-input', to: 'verify' },
      { from: 'verify', to: 'fork' }, ...['correctness', 'security'].map(to => ({ from: 'fork', to })),
      ...['correctness', 'security'].map(from => ({ from, to: 'join' })), { from: 'join', to: 'review-verify' },
      { from: 'review-verify', to: 'readiness' }, { from: 'readiness', to: 'deliver', outcome: 'deliver' },
      { from: 'readiness', to: 'rework', outcome: 'rework' }, { from: 'deliver', to: 'delivered' }
    ],
    roundPolicy: { entryNodeKey: 'implementation', onRework: 'await_new_subject_then_next_round', onLimit: 'attention',
      newVersionWhileActive: 'supersede_round', terminalOutcomes: ['delivered', 'rework'] },
    failurePolicy: { requiredNodeFailure: 'block_and_attention', unknownExecution: 'inspect_without_replay' },
    presentation: { views: ['tasks', 'pipeline', 'agent_timeline'], evidenceTypes: [refs.candidateSchema, refs.verificationSchema, refs.findings, refs.deliverySchema] }
  },
  binding: { templateRef: TEMPLATE, roleBindings: {}, executorBindings: { service: { kind: 'service', roleKey: 'system', selectionKey: 'loopfactory-files' }, ...Object.fromEntries(
    ['developer', 'verifier', 'correctness', 'security', 'review-verifier', 'delivery'].map(key => [key, { kind: 'assistant', roleKey: key, selectionKey: null, appointmentId: null }])
  ) }, parameters: { blockingPriorities: ['P0', 'P1'],
      deliveryFormat: 'zip_and_files', archiveContents: ['source', 'test', 'report'] },
    limits: { maxConcurrentExecutions: 2, maxTechnicalAttemptsPerNode: 2, runTimeoutMinutes: 1440,
      nativeModelBudget: { maxCalls: 300, maxTokens: 100000000, reservationTokens: 10000 } } },
  nativeModelBudgetPolicy: { maxTokensDefaultSource: 'host', maximum: { maxCalls: 300, maxTokens: 100000000, reservationTokens: 10000 } }
})
export const fileDescriptors: ProjectPipelineExtensionDescriptor[] = [
  ...[refs.subjectSchema, refs.dispatchSchema, refs.candidateSchema, refs.verificationSchema, refs.deliverySchema].map(ref => ({ kind: 'schema' as const, ref })),
  { kind: 'subject', ref: refs.subject, outputSchemaRef: refs.subjectSchema },
  { kind: 'operation', ref: refs.implementationOperation, effects: 'isolated_write', idempotency: 'keyed_receipt', retry: 'after_confirmed_failure',
    requiredCapabilities: [], inputs: { requirement: one(refs.subjectSchema) }, outputs: { candidate: refs.candidateSchema } },
  // Keep the two original handlers available to runs pinned to the 1.0 definition.
  { kind: 'subscription', ref: refs.implementationSubscription, outputs: { candidate: refs.candidateSchema } },
  { kind: 'operation', ref: refs.snapshot, effects: 'isolated_write', idempotency: 'keyed_receipt', requiredCapabilities: [],
    inputs: { candidate: one(refs.candidateSchema) }, outputs: { snapshot: refs.reviewBundle } },
  { kind: 'operation', ref: refs.dispatch, effects: 'isolated_write', idempotency: 'keyed_receipt', retry: 'after_confirmed_failure', requiredCapabilities: [],
    inputs: { requirement: one(refs.subjectSchema) }, outputs: { dispatch: refs.dispatchSchema } },
  { kind: 'operation', ref: refs.verify, effects: 'isolated_write', idempotency: 'keyed_receipt', retry: 'after_confirmed_failure', requiredCapabilities: [],
    inputs: { candidate: one(refs.candidateSchema) }, outputs: { verification: refs.verificationSchema } },
  { kind: 'operation', ref: refs.deliver, effects: 'isolated_write', idempotency: 'keyed_receipt', retry: 'after_confirmed_failure', requiredCapabilities: [],
    inputs: { candidate: one(refs.candidateSchema), verification: one(refs.verificationSchema), review: one(refs.findings) }, outputs: { delivery: refs.deliverySchema } },
  { kind: 'policy', ref: refs.implementationOutcome, outcomes: ['ready', 'rework'] },
  { kind: 'policy', ref: refs.readiness, outcomes: ['deliver', 'rework'] }
]
@Injectable() @ProjectPipelineContributor('loopfactory-files')
export class FileDeliveryContribution {
  readonly key = 'loopfactory-files'
  readonly configurations = [fileConfiguration]
  readonly descriptors = fileDescriptors
  readonly forms = [projectPipelineConfigurationFormSchema.parse({ templateRef: TEMPLATE,
    description: label('Coding Agent implementation, independent verification, Code Review and immutable local package export.',
      'Coding Agent 实现、独立执行验证、Code Review 与原始包本地导出。不会发布或代表平台正式接受。'),
    assistantSlots: [['developer', '开发协调'], ['verifier', '执行验证'], ['correctness', '正确性审查'],
      ['security', '安全审查'], ['review-verifier', '审查复核'], ['delivery', '本地交付']]
      .map(([slot, title]) => ({ slot, label: label(slot, title) })),
    parameters: [{ key: 'blockingPriorities', type: 'multi_choice', minItems: 1,
      label: label('Review priorities requiring rework', '需要返工的审查严重级别'),
      options: ['P0', 'P1', 'P2', 'P3'].map(value => ({ value, label: label(value, value) })) },
      { key: 'deliveryFormat', type: 'choice', label: label('Delivery format', '交付格式'), options: [
        { value: 'zip_and_files', label: label('ZIP and individual files', 'ZIP 与独立文件') },
        { value: 'zip', label: label('ZIP only', '仅 ZIP') },
        { value: 'files', label: label('Individual files only', '仅独立文件') }
      ] },
      { key: 'archiveContents', type: 'multi_choice', minItems: 0,
        label: label('Include in ZIP alongside the installable package', 'ZIP 除安装包外还包含'), options: [
          { value: 'source', label: label('Source and documentation', '源码与文档') },
          { value: 'test', label: label('Tests', '测试代码') },
          { value: 'report', label: label('Verification and review reports', '验证与审查报告') }
        ] }]
  })]
}
