import 'reflect-metadata'
import { applicationName, manifest, projectTypes, resources, capabilities } from './application.js'
import { XpertServerPlugin, type XpertPlugin } from '@xpert-ai/plugin-sdk'
import { LoopFactoryCatalog } from './catalog.js'
import { LoopFactoryMiddleware } from './middleware.js'
import { LoopFactoryDashboard } from './dashboard.js'
import { LoopFactoryView } from './view.js'
import { template } from './template.js'
import { appRoles, projectPipelines } from './project-sops.js'
import { assistantSuite } from './suite.js'
import { brandIcons } from './brand.js'
import { modules, entities, configSchema, configForm, templates, registerModules, stopModules, type InputConfig } from './modules.js'
@XpertServerPlugin({ entities, providers: [LoopFactoryCatalog, LoopFactoryMiddleware, LoopFactoryDashboard, LoopFactoryView] })
export class LoopFactoryModule {}
const plugin: XpertPlugin<InputConfig> = {
  meta: { name: manifest.name, version: manifest.version, level: manifest.xpert.plugin.level,
    artifactNamespace: manifest.xpert.plugin.artifactNamespace, category: 'middleware', author: 'XpertAI',
    displayName: 'LoopFactory', icon: brandIcons.factory, description: manifest.description, targetApps: ['xpert'],
    targetAppMeta: { xpert: { types: ['business-app', 'assistant-tool', 'workbench-view', 'assistant-template'], capabilities, marketplace: { category: 'developer-tools', contents: [{
      type: 'app', name: applicationName, displayName: template.title, description: template.description,
      icon: brandIcons.factory, projectTypes, appRoles, projectPipelines,
      appConfig: { scope: ['organization', 'personal'], assistantTemplateKey: template.key, assistantSuite,
        workspace: { mode: 'dedicated', name: { en_US: 'LoopFactory', zh_Hans: 'LoopFactory 编程工作台' }, sharing: 'organization' },
        knowledgebases: [], modelRequirements: { primary: true }, entry: { type: 'assistant-chat' } }
    }, ...resources] } } } },
  config: { schema: configSchema, formSchema: configForm, defaults: configSchema.parse({}) }, templates,
  permissions: modules.codeReview.permissions,
  onStop: stopModules,
  register(context) { return { module: LoopFactoryModule, global: true, ...registerModules(context) } }
}
export default plugin
