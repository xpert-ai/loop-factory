import type { PluginMarketplaceAppAssistantSuite } from '@xpert-ai/contracts'

const label = (en_US: string, zh_Hans: string) => ({ en_US, zh_Hans })
const packageTitles = [label('Local package workbench', '本地包工作台'), label('Implementation coordinator', '实现协调'),
  label('Independent execution verifier', '独立执行验证'), label('Local package delivery', '本地包交付')]
const reviewTitles = [label('Code review workbench', '代码审查工作台'), label('Correctness reviewer', '正确性审查'),
  label('Security reviewer', '安全审查'), label('Review verifier', '审查复核')]
const deliveryTitles = [label('Software delivery coordinator', '软件交付协调'), label('Software developer', '软件开发'),
  label('Software reviewer', '软件评审')]
/** Pipeline owns orchestration. Publishing these members does not grant the entry delegation tools. */
export const assistantSuite = {
  version: '1', coordinatorAgentKey: 'loopfactory-assistant', coordinatorRoleKeys: [], roles: [],
  standaloneAssistants: [
    ...['entry', 'developer', 'verifier', 'delivery'].map((role, index) => ({ key: `package-${role}`, title: packageTitles[index],
      templateKey: `loopfactory-package-${role}`, primaryAgentKey: `loopfactory-package-${role}` })),
    ...['entry', 'correctness', 'security', 'verifier'].map((role, index) => ({ key: `review-${role}`, title: reviewTitles[index],
      templateKey: `loopfactory-review-${role}`, primaryAgentKey: `loopfactory-review-${role}` })),
    { key: 'file-coordinator', title: label('Coding task coordinator', '编程任务协调'), templateKey: 'loopfactory-file-coordinator', primaryAgentKey: 'loopfactory-file-coordinator' },
    { key: 'coding-delivery', title: label('Coding project delivery', '编码项目交付'), templateKey: 'coding-project-delivery', primaryAgentKey: 'coding-coordinator' },
    { key: 'pr-review', title: label('PR code review', 'PR 代码审查'), templateKey: 'code-review-assistant', primaryAgentKey: 'Agent_Review' },
    ...['coordinator', 'developer', 'reviewer'].map((role, index) => ({ key: `software-${role}`, title: deliveryTitles[index],
      templateKey: `software-delivery-${role}`, primaryAgentKey: `delivery_${role}` }))
  ]
} satisfies PluginMarketplaceAppAssistantSuite
