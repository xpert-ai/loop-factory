import { createRemoteI18n } from '@xpert-ai/plugin-shadcn-ui/i18n'
const en = {
  title: 'Coding Agent accounts', description: 'Save multiple accounts. Compatible programs use your chosen default account.',
  accountList: 'Saved accounts', addAccount: 'Add account', accountName: 'Account name', createAccount: 'Create account',
  defaultAccount: 'Default', setDefault: 'Use by default', rename: 'Rename', saveName: 'Save name', inUse: 'In use',
  noAccounts: 'Add an account to sign in.', missingAccount: 'The selected account is unavailable. Select an existing account.',
  defaultHint: 'Changing the default affects new programs only. Running programs keep their original account.',
  loading: 'Loading accounts…', refresh: 'Refresh', empty: 'No account sources are available.', source: 'Account source',
  select: 'Select an account source', manage: 'Open account management', saved: 'Account configuration saved.',
  apiKey: 'API key', configure: 'Configure API key', save: 'Save key', signOut: 'Sign out', cancel: 'Cancel',
  keyOnly: 'Claude Code uses an Anthropic API key. Device login is unavailable.',
  keyHint: 'The saved key is never displayed again. Leave this field empty until you want to replace it.',
  personal: 'Your account', native: 'Account login', keyUnavailable: 'Protected account storage is not configured. Ask your administrator to enable it.',
  executionUnavailable: 'The account is saved. Its execution environment is not ready yet.',
  nativeUnavailable: 'The sign-in environment is not ready yet. Please contact your administrator.',
  loginUnavailable: 'The original login operation is currently unavailable. Refresh to check it; no new login was started.',
  deviceInstructions: 'Open the login page and enter this code using your Codex account.', openLogin: 'Open Codex login',
  deviceExpiry: 'This request expires at {{time}}. Keep this page open to collect the result.', waitingCode: 'Waiting for the login code…',
  cancelLogin: 'Cancel login', signOutPending: 'Stopping the current program before removing this account.',
  signed_out: 'Not signed in', signing_in: 'Signing in', ready: 'Account saved', reauthentication_required: 'Sign in again',
  unavailable: 'Unavailable', stopping: 'Stopping active use', failed: 'The operation could not be completed. Refresh to check the current state.',
  missing: 'The selected extension is unavailable. Its reference has been retained.', previous: 'Previous', next: 'Next',
  page: 'Page {{page}}', status: 'Status', sourceUnavailable: 'This account source is temporarily unavailable.',
  navigationFailed: 'The management page could not be opened. Your selection is unchanged.'
}
const zh: Record<keyof typeof en, string> = {
  keyOnly: 'Claude Code 使用 Anthropic API Key，不支持设备登录。',
  title: 'Coding Agent 账号', description: '保存多个账号，当前范围内兼容的程序使用你选择的默认账号。',
  accountList: '已保存账号', addAccount: '新增账号', accountName: '账号名称', createAccount: '创建账号',
  defaultAccount: '默认', setDefault: '设为默认', rename: '修改名称', saveName: '保存名称', inUse: '使用中',
  noAccounts: '新增一个账号后开始登录。', missingAccount: '所选账号不可用，请选择已有账号。',
  defaultHint: '切换默认账号仅影响新启动的程序，运行中的程序继续使用原账号。',
  loading: '正在读取账号…', refresh: '刷新', empty: '暂无可用的账号来源。', source: '账号来源',
  select: '选择账号来源', manage: '打开账号管理', saved: '账号配置已保存。',
  apiKey: 'API Key', configure: '配置 API Key', save: '保存密钥', signOut: '退出登录', cancel: '取消',
  keyHint: '已保存的密钥不会回显。需要更换时再输入新密钥。',
  personal: '我的账号', native: '账号登录', keyUnavailable: '受保护账号存储尚未配置，请联系管理员启用。',
  executionUnavailable: '账号已保存，执行环境尚未就绪。',
  nativeUnavailable: '登录环境尚未就绪，请联系管理员。',
  loginUnavailable: '暂时无法连接原登录操作，请刷新确认；未发起新的登录。',
  deviceInstructions: '打开登录页面，使用你的 Codex 账号输入以下授权码。', openLogin: '打开 Codex 登录',
  deviceExpiry: '本次请求于 {{time}} 到期，请保持此页面打开以接收结果。', waitingCode: '正在等待登录授权码…',
  cancelLogin: '取消登录', signOutPending: '正在停止当前程序，停止后将移除账号认证。',
  signed_out: '未登录', signing_in: '登录中', ready: '账号已保存', reauthentication_required: '需要重新登录',
  unavailable: '不可用', stopping: '正在停止使用', failed: '操作未完成，请刷新确认当前状态。',
  missing: '所选扩展不可用，已保留原选择引用。', previous: '上一页', next: '下一页',
  page: '第 {{page}} 页', status: '状态', sourceUnavailable: '此账号来源暂时不可用。',
  navigationFailed: '暂时无法打开管理页面，已保留当前选择。'
}
export const i18n = createRemoteI18n({ en, 'zh-Hans': zh }, 'en')
export type MessageKey = keyof typeof en
const states: Record<string, MessageKey> = { ready:'ready', signed_out:'signed_out', signing_in:'signing_in',
  reauthentication_required:'reauthentication_required', unavailable:'unavailable', stopping:'stopping' }
export const stateLabel = (value: string) => i18n.t(states[value] ?? 'unavailable')
export const sourceLabel = (label: { en_US: string; zh_Hans: string }, _locale: string) => i18n.label(label)
