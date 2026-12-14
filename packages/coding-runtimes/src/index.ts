import 'reflect-metadata'
import { createRequire } from 'node:module'
import { XpertServerPlugin, type XpertPlugin } from '@xpert-ai/plugin-sdk'
import { configSchema, configForm, CONFIG } from './config.js'
import { CodingOutputDelivery } from './delivery.js'
import { LoopFactoryClaude } from './claude.js'
import { LoopFactoryCodex } from './codex.js'
import { TypeOrmModule } from '@nestjs/typeorm'
import { CODING_CONTRIBUTIONS } from './contracts.js'
import { CodingAgentAccount, CodingAccountDefault } from './accounts/entity.js'
import { AccountCipher } from './accounts/cipher.js'
import { CodingAccountStore } from './accounts/store.js'
import { CodingAgentAccountService } from './accounts/service.js'
import { CodingAccountSessions } from './accounts/sessions.js'
import { CodingAccountView } from './accounts/view.js'
import { CodingAccountMiddleware } from './accounts/middleware.js'
import { CodingIntegrations } from './extensions/catalog.js'
import { CodexFileContribution, ClaudeFileContribution } from './extensions/local-contributions.js'
import { brandIcons } from './brand.js'
const manifest = createRequire(import.meta.url)('../package.json')
export const entities = [CodingAgentAccount, CodingAccountDefault]
@XpertServerPlugin({ imports: [TypeOrmModule.forFeature([CodingAgentAccount, CodingAccountDefault])], entities: [CodingAgentAccount, CodingAccountDefault],
  providers: [LoopFactoryCodex, LoopFactoryClaude, CodingOutputDelivery, AccountCipher, CodingAccountStore, CodingAgentAccountService, CodingAccountSessions, CodingAccountView,
    CodingAccountMiddleware, CodingIntegrations, { provide: CODING_CONTRIBUTIONS, useExisting: CodingIntegrations }, CodexFileContribution, ClaudeFileContribution],
  exports: [CodingAgentAccountService, CodingIntegrations, CODING_CONTRIBUTIONS] })
export class CodingRuntimesModule {}
export const plugin: XpertPlugin = {
  meta: { name: manifest.name, version: manifest.version, level: manifest.xpert.module.level,
    artifactNamespace: manifest.xpert.module.artifactNamespace, category: 'integration', author: 'XpertAI',
    displayName: { en_US: 'LoopFactory Runtimes', zh_Hans: 'LoopFactory 编程执行器', zh_Hant: 'LoopFactory 程式設計執行器' },
    icon: brandIcons.runtime,
    description: manifest.description, targetApps: ['xpert'], targetAppMeta: { xpert: { types: ['assistant-tool'] } } },
  config: { schema: configSchema, formSchema: configForm, defaults: configSchema.parse({}) },
  register(context) { return { module: CodingRuntimesModule, global: true, providers: [{ provide: CONFIG,
    useValue: async () => configSchema.parse(context.readConfig ? await context.readConfig() : context.config) }] } }
}
export default plugin
export { configSchema, configForm } from './config.js'
