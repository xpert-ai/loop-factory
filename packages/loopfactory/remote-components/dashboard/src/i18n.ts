import { createRemoteI18n } from '@xpert-ai/plugin-shadcn-ui/i18n'
const en = {
  title: 'Project overview', project: 'Project', chooseProject: 'Choose a readable project',
  window: 'Execution window', days: 'Last {{count}} days', refresh: 'Refresh', openPipeline: 'Open project pipeline',
  overview: 'Runs', sops: 'Coding SOPs', loading: 'Reading project data…',
  noProject: 'Choose a project to inspect its pipelines and available Coding SOPs.',
  noProjects: 'No readable projects are available in this workspace scope.',
  readFailed: 'Project data could not be read. Check access and refresh.',
  navigationFailed: 'Navigation was unavailable. The current selection is preserved; try again.',
  analyticsUnavailable: 'Pipeline statistics are unavailable. Refresh or open the project pipeline.',
  catalogUnavailable: 'The project SOP catalog is unavailable. Refresh to try again.',
  instances: 'Pipeline instances', needsYou: 'Needs human input', active: 'Running work nodes', success: 'Execution success rate',
  rateDenominator: '{{succeeded}} succeeded / {{terminal}} terminal attempts', unavailable: 'No samples',
  noAcceptance: 'Execution success and node completion do not establish formal delivery acceptance.',
  currentStates: 'Current work nodes', attemptStates: 'Recorded execution attempts',
  currentScope: 'Current rounds · selected work nodes',
  executionScope: 'Attempts actually started within the selected window; all linked rounds.',
  snapshot: 'Snapshot {{time}}', range: '{{from}} to {{to}} (end excluded)',
  coverage: 'Coverage details', coverageText: '{{missingRounds}} instances without a current round; {{missingStarts}} attempts without start times; {{outside}} attempts outside the window.',
  absentMetrics: 'Rework rate, stage duration and formally accepted deliveries are not available in this projection.',
  state: 'State', count: 'Count', noNodes: 'No current work nodes.', noAttempts: 'No recorded attempts in this window.',
  runs: 'Pipeline runs', filter: 'Runs containing', all: 'All runs', runTitle: 'Run', template: 'Template',
  work: 'Completed / work nodes', attempts: 'Attempts', openRun: 'Open run', noRuns: 'No pipeline runs match this selection.',
  previous: 'Previous', next: 'Next', pagination: 'Page {{page}} of {{pages}} · {{total}} runs',
  available: 'In project catalog', notAvailable: 'Not in project catalog', pending: 'Pending acceptance',
  discoveryOnly: 'Catalog presence confirms discovery only. Check roles, source access and execution environment in the scenario Assistant.',
  missingCatalog: 'A missing template does not establish whether its plugin is installed.',
  reviewPr: 'Pull request review', reviewLocal: 'Local Git review', deliveryLegacy: 'Existing software delivery',
  codingLegacy: 'Existing cloud-computer delivery', featurePr: 'File handoff: requirement to PR', packageLocal: 'File handoff: local package',
  unknownSop: 'Other Coding SOP', version: 'Version {{version}}',
  running: 'Running', completed: 'Completed', succeeded: 'Succeeded', failed: 'Failed', cancelled: 'Cancelled',
  blocked: 'Blocked', unknown: 'Unknown', queued: 'Queued', waiting: 'Waiting',
  idle: 'Not started', activeState: 'Active', paused: 'Paused', awaiting_new_subject: 'Awaiting new revision',
  needsYouFilter: 'Human input needed', showValues: 'Read chart values', closeValues: 'Hide chart values'
}
const zh: Record<keyof typeof en, string> = {
  title: '项目运行看板', project: '项目', chooseProject: '选择可访问的项目',
  window: '执行时间范围', days: '最近 {{count}} 天', refresh: '刷新', openPipeline: '打开项目流水线',
  overview: '运行概览', sops: '编程 SOP', loading: '正在读取项目数据…',
  noProject: '选择项目，查看原生流水线和可用的编程 SOP。', noProjects: '当前工作区范围内没有可读项目。',
  readFailed: '无法读取项目数据，请检查权限后刷新。', navigationFailed: '暂时无法打开目标，已保留当前选择，可再次尝试。',
  analyticsUnavailable: '暂时无法读取流水线统计，可刷新或打开项目流水线。', catalogUnavailable: '暂时无法读取项目 SOP 目录，请刷新重试。',
  instances: '流水线实例', needsYou: '需人工处理的节点', active: '运行中工作节点', success: '执行成功率',
  rateDenominator: '{{succeeded}} 次成功 / {{terminal}} 次终态执行', unavailable: '暂无样本',
  noAcceptance: '执行成功或节点完成，不等同于交付已正式验收。',
  currentStates: '当前工作节点', attemptStates: '已记录的执行', currentScope: '当前轮次 · 已选路径的工作节点',
  executionScope: '按所选时间范围内实际开始的执行统计，包含已关联历史轮次。',
  snapshot: '数据快照 {{time}}', range: '{{from}} 至 {{to}}（不含结束时刻）',
  coverage: '数据覆盖说明', coverageText: '{{missingRounds}} 个实例没有当前轮次；{{missingStarts}} 次执行缺少开始时间；{{outside}} 次执行在时间范围外。',
  absentMetrics: '当前投影尚未提供返工率、阶段耗时和正式验收交付数量。',
  state: '状态', count: '数量', noNodes: '暂无当前工作节点。', noAttempts: '该时间范围内没有执行记录。',
  runs: '流水线运行', filter: '包含以下状态的运行', all: '全部运行', runTitle: '运行', template: '模板',
  work: '已完成 / 工作节点', attempts: '执行次数', openRun: '打开运行', noRuns: '没有符合当前条件的流水线运行。',
  previous: '上一页', next: '下一页', pagination: '第 {{page}} / {{pages}} 页 · 共 {{total}} 条运行',
  available: '项目目录可见', notAvailable: '当前项目目录未提供', pending: '待验收',
  discoveryOnly: '目录可见仅表示流程可发现。请在场景助手中检查角色、源码权限和执行环境。',
  missingCatalog: '缺少模板不能据此判断插件是否安装。',
  reviewPr: 'PR 代码审查', reviewLocal: '本地 Git 审查', deliveryLegacy: '兼容软件交付', codingLegacy: '兼容云电脑交付',
  featurePr: '文件交接：需求到 PR', packageLocal: '文件交接：本地软件包', unknownSop: '其他编程 SOP', version: '版本 {{version}}',
  running: '运行中', completed: '已完成', succeeded: '成功', failed: '失败', cancelled: '已取消', blocked: '阻塞',
  unknown: '未知', queued: '排队中', waiting: '等待中', idle: '未开始', activeState: '运行中', paused: '已暂停',
  awaiting_new_subject: '等待新版本', needsYouFilter: '需要人工处理', showValues: '查看图表数值', closeValues: '收起图表数值'
}
export const i18n = createRemoteI18n({ en, 'zh-Hans': zh }, 'en')
export type MessageKey = keyof typeof en
const states: Record<string, MessageKey> = { running: 'running', completed: 'completed', succeeded: 'succeeded', failed: 'failed',
  cancelled: 'cancelled', blocked: 'blocked', unknown: 'unknown', queued: 'queued', waiting: 'waiting',
  idle: 'idle', active: 'activeState', paused: 'paused', awaiting_new_subject: 'awaiting_new_subject' }
export const stateLabel = (state: string) => i18n.t(states[state] ?? 'unknown')
const sopLabels: Record<string, MessageKey> = {
  'loopfactory.review-pr@1': 'reviewPr', 'loopfactory.review-local@1': 'reviewLocal',
  'loopfactory.delivery-legacy@1': 'deliveryLegacy', 'loopfactory.coding-project-legacy@1': 'codingLegacy',
  'loopfactory.feature-pr@1': 'featurePr', 'loopfactory.package-local@1': 'packageLocal'
}
export const sopLabel = (key: string) => i18n.t(sopLabels[key] ?? 'unknownSop')
