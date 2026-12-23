import type { XpertPlugin } from '@xpert-ai/plugin-sdk'
import { codingProjectConfigurationSchema } from './project-configuration'
import { z } from 'zod/v3'
import manifest from '../package.json'
import { PLUGIN_NAME, NAMESPACE, FEATURE, label } from './constants'
import { configSchema, CONFIG_READER } from './schemas'
import { CodingProjectModule } from './coding-project.module'
import { deliveryTemplate } from './template'
import { fileCoordinatorTemplate } from './file-coordinator.template'
import { fileDeliveryTemplates } from './file-delivery/templates'
import { FILE_FEATURE } from './file-delivery/contracts'
import { brandIcons } from './brand'
import { createAssistantTitleCatalog } from './assistant-title-catalog'

export const plugin: XpertPlugin<z.input<typeof configSchema>> = {
  meta: {
    name: PLUGIN_NAME,
    version: manifest.version,
    level: manifest.xpert.module.level as 'system',
    artifactNamespace: manifest.xpert.module.artifactNamespace,
    category: 'middleware',
    author: 'XpertAI',
    displayName: label('Coding Projects', '软件开发项目'),
    icon: brandIcons.coding,
    description: label(manifest.description, '软件开发项目、独立验收、人工发布确认与跨实例交付流水线。'),
    targetApps: ['xpert'],
    targetAppMeta: {
      xpert: {
        types: ['business-app', 'assistant-tool'],
        capabilities: [FEATURE, FILE_FEATURE],
        marketplace: {
          category: 'developer-tools',
          contents: [
            ...fileDeliveryTemplates.map(template => ({ type: 'assistant-template' as const, name: template.key,
              displayName: template.title, description: template.description, icon: template.icon })),
            {
              type: 'assistant-template',
              name: fileCoordinatorTemplate.key,
              icon: fileCoordinatorTemplate.icon,
              displayName: fileCoordinatorTemplate.title,
              description: fileCoordinatorTemplate.description
            },
            {
              type: 'assistant-template',
              name: deliveryTemplate.key,
              icon: deliveryTemplate.icon,
              displayName: deliveryTemplate.title,
              description: deliveryTemplate.description
            },
            {
              type: 'skill',
              name: 'coding-project-delivery',
              displayName: label('Coding Project delivery', '软件开发项目交付'),
              description: label(
                'Coordinate development, independent review and formal acceptance.',
                '协调开发、独立评审与正式验收。'
              )
            },
            {
              type: 'skill',
              name: 'cloud-project-delivery',
              displayName: label('Cloud Project delivery', '云项目交付'),
              description: label(
                'Delegate implementation and review through cloud Project tasks.',
                '通过云项目任务派发实现与评审。'
              )
            },
            {
              type: 'app',
              name: 'coding',
              icon: brandIcons.coding,
              displayName: label('Coding Projects', '软件开发项目'),
              projectTypes: [
                {
                  key: 'coding',
                  icon: brandIcons.coding,
                  title: label('Coding project', '软件开发项目'),
                  binding: { kind: 'project' },
                  configuration: { schema: codingProjectConfigurationSchema }
                }
              ]
            }
          ]
        }
      }
    }
  },
  config: { schema: configSchema, defaults: { targets: [], repositories: [] } },
  templates: createAssistantTitleCatalog([deliveryTemplate, fileCoordinatorTemplate, ...fileDeliveryTemplates]),
  register(ctx) {
    return {
      module: CodingProjectModule,
      global: true,
      providers: [
        {
          provide: CONFIG_READER,
          useValue: async () => configSchema.parse(ctx.readConfig ? await ctx.readConfig() : ctx.config)
        }
      ]
    }
  }
}
export default plugin
export { entities } from './coding-project.module'
export { configSchema } from './schemas'

export { LocalPackageReport, type PackageSample } from './file-delivery/dashboard'
