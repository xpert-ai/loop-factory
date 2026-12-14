import { Injectable } from '@nestjs/common'
import { AgentMiddlewareStrategy, type IAgentMiddlewareStrategy, type IAgentMiddlewareContext, type AgentMiddleware } from '@xpert-ai/plugin-sdk'
import type { TAgentMiddlewareMeta } from '@xpert-ai/contracts'
import { brandIcons } from '../brand.js'
export const ACCOUNT_FEATURE = 'loopfactory_runtimes.account_management'
export const ACCOUNT_MIDDLEWARE = 'loopfactory_runtimes-account-management'
@Injectable()
@AgentMiddlewareStrategy(ACCOUNT_MIDDLEWARE)
export class CodingAccountMiddleware implements IAgentMiddlewareStrategy<Record<string, never>> {
  readonly meta: TAgentMiddlewareMeta = { name: ACCOUNT_MIDDLEWARE, features: [ACCOUNT_FEATURE],
    label: { en_US: 'Coding Agent accounts', zh_Hans: 'Coding Agent 账号', zh_Hant: 'Coding Agent 帳號' },
    icon: brandIcons.accounts,
    description: { en_US: 'Human account management View. No credential or login tools are exposed to the model.', zh_Hans: '为用户提供账号管理界面，不向模型开放认证操作。', zh_Hant: '為使用者提供帳號管理介面，不向模型開放驗證操作。' },
    configSchema: { type: 'object', properties: {}, additionalProperties: false } }
  getToolNames() { return [] }
  createMiddleware(_options: Record<string, never>, _context: IAgentMiddlewareContext): AgentMiddleware {
    return { name: ACCOUNT_MIDDLEWARE, tools: [] }
  }
}
