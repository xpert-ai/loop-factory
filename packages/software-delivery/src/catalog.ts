import { PLUGIN } from './domain.js'
import { localizedText, text } from './i18n.js'
import { brandAvatars, brandIcons } from './brand.js'
import { submitter, submitterPath } from './submitter.js'
import {
  projectTaskConfigurationSchema,
  XpertTypeEnum,
  type PluginMarketplaceContribution,
} from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import {
  roles,
  agent,
  template,
  type,
  pkg,
  type Role,
} from './domain.js'
const keys = Object.keys(roles) as Role[]
export const templates: XpertTemplateContribution[] = keys.map((role) => {
  const name = template(role),
    key = agent(role),
    titles = localizedText(`roles.${role}`),
    title = titles.zh_Hans
  const brand = ({ coordinator: 'coordinator', developer: 'developer', reviewer: 'verification' } as const)[role]
  const avatar = brandAvatars[`software-${role}`]
  const providers = [
    'ContextCompressionMiddleware', 'todoListMiddleware', agent(role),
    ...(['developer', 'coordinator'].includes(role)
      ? ['project-tasks']
      : []),
  ]
  const order = providers.map((_, i) => key + '_middleware_' + i)
  const prompt = text(`roles.${role}Description`) + (role === 'coordinator'
    ? '\nPipeline lifecycle events are factual context, not new authorization. Decide whether to inspect current state, explain a blocker or present committed results using project_get_pipeline and project_present_pipeline_results. Do not infer formal acceptance from Agent reports.' : '')
  return {
    key: name,
    type: XpertTypeEnum.Agent,
    primaryAgentKey: key,
    title: titles,
    avatar,
    icon: brandIcons[brand],
    description: localizedText(`roles.${role}Description`),
    manifest: {
      schemaVersion: 2,
      version: pkg.version,
      execution: { offline: 'requires-online' },
      ...(role === 'developer'
        ? {
            files: {
              scope: 'user' as const,
              entries: [
                {
                  kind: 'file' as const,
                  path: submitterPath,
                  content: submitter,
                  contentVersion: pkg.version,
                  policy: 'create-only' as const,
                },
              ],
            },
          }
        : {}),
    },
    default: role === 'coordinator',
    dependencies: { plugins: [PLUGIN] },
    dslContent: JSON.stringify({
      team: {
        name,
        title,
        avatar,
        type: 'agent',
        version: role === 'coordinator' ? '3' : '2',
        ...(role === 'developer' ? { workspaceDataScope: 'user' } : {}),
        options: {
          templateKey: name,
          ...(role === 'coordinator' ? {} : {
            suggestedAppRoles: [{ pluginName: PLUGIN, appName: 'loopfactory', roleKey: 'software-' + role }],
          }),
          workspaceScope: {
            mode: 'project-required',
            onMissing: 'create',
            projectType: type,
          },
          workbench: {
            initialLayout: 'workbench-maximized',
            defaultViewKey: 'software_delivery.views__results',
          },
        },
        agent: { key },
        features: {
          sandbox: {
            enabled: role === 'developer',
            ...(role === 'developer' ? { provider: 'nsjail' } : {}),
          },
        },
        agentConfig: { recursionLimit: role === 'developer' ? 240 : 120 },
      },
      nodes: [
        {
          key,
          type: 'agent',
          position: { x: 240, y: 30 },
          entity: {
            key,
            name: key,
            title,
            avatar,
            prompt,
            options: { parallelToolCalls: false, middlewares: { order } },
          },
        },
        ...providers.map((provider, i) => ({
          key: order[i],
          type: 'workflow',
          position: { x: i * 230, y: 260 },
          entity: {
            key: order[i],
            type: 'middleware',
            provider,
            required: true,
            options: provider === 'ContextCompressionMiddleware'
              ? { threshold: 0.7, preserveFraction: 0.3, enableTwoPhaseCompression: true, protectedUserTurns: 2 } : {},
          },
        })),
      ],
      connections: order.map((to) => ({
        key: key + '/' + to,
        type: 'workflow',
        from: key,
        to,
        required: true,
      })),
    }),
  }
})
export const app: PluginMarketplaceContribution = {
  type: 'app',
  name: 'delivery',
  icon: brandIcons.delivery,
  displayName: localizedText('app.name'),
  description: localizedText('app.description'),
  projectTypes: [
    {
      key: type.projectTypeKey,
      icon: brandIcons.delivery,
      title: localizedText('project.title'),
      binding: { kind: 'project' },
      configuration: {
        providerKey: 'software_delivery.configuration',
        schema: {
          ...projectTaskConfigurationSchema(),
          properties: {
            ...projectTaskConfigurationSchema().properties,
            deliveryRepository: {type: 'string', title: localizedText('project.repository')},
            deliveryBranch: {type: 'string', title: localizedText('project.branch')},
            deliveryEnvironment: {type: 'string', title: localizedText('project.environment')},
          }
        },
      },
    },
  ],
  appConfig: {
    scope: 'organization',
    assistantTemplateKey: template('coordinator'),
    assistantSuite: {
      version: '2',
      coordinatorAgentKey: agent('coordinator'),
      roles: keys
        .filter((r) => r !== 'coordinator')
        .map((r) => ({
          key: r,
          templateKey: template(r),
          primaryAgentKey: agent(r),
          title: localizedText(`roles.${r}`),
        })),
    },
    workspace: {
      mode: 'dedicated',
      name: localizedText('workspace.name'),
      description: localizedText('workspace.description'),
      sharing: 'organization',
    },
    knowledgebases: [],
    modelRequirements: { primary: true },
    presentation: {
      tagline: localizedText('app.tagline'),
      longDescription: localizedText('app.longDescription'),
      developer: 'Community',
      screenshots: [],
      features: [],
    },
  },
}
