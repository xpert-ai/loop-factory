import type { PluginContext, XpertTemplateCatalogProvider } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import type { JsonSchemaObjectType } from '@xpert-ai/contracts'
import { zodToJsonSchema } from 'zod-to-json-schema'
import type { DynamicModule, Provider, Type } from '@nestjs/common'
import { MODULE_METADATA } from '@nestjs/common/constants.js'
import { plugin as runtimes, entities as runtimeEntities, configSchema as runtimeSchema, configForm as runtimeForm } from '@loopfactory/runtimes'
import { plugin as codingProject, entities as codingEntities, configSchema as codingSchema } from '@loopfactory/coding-project'
import { plugin as codeReview, entities as reviewEntities, configSchema as reviewSchema, configForm as reviewForm, CodeReviewPlugin } from '@loopfactory/code-review'
import { plugin as softwareDelivery, entities as deliveryEntities, configSchema as deliverySchema } from '@loopfactory/software-delivery'
import { createAssistantTitleCatalog } from './assistant-title-catalog.js'
import { template } from './template.js'

export const modules = { runtimes, codingProject, codeReview, softwareDelivery }
const scenarioMeta = [codingProject, codeReview, softwareDelivery].map(part => part.meta.targetAppMeta?.xpert)
const contents = scenarioMeta.flatMap(meta => meta?.marketplace?.contents ?? [])
export const projectTypes = contents.flatMap(item => item.type === 'app' ? item.projectTypes ?? [] : [])
export const resources = contents.filter(item => item.type !== 'app')
export const capabilities = [...new Set(scenarioMeta.flatMap(meta => meta?.capabilities ?? []))]
export const entities: Type[] = [...runtimeEntities, ...codingEntities, ...reviewEntities, ...deliveryEntities]
export const configSchema = z.object({
  runtimes: runtimeSchema.default({}),
  codingProject: codingSchema.default({}),
  codeReview: reviewSchema.default({}),
  softwareDelivery: deliverySchema.default({})
}).strict()
export type InputConfig = z.input<typeof configSchema>
export type Config = z.output<typeof configSchema>
export const configForm: JsonSchemaObjectType = {
  type: 'object' as const,
  properties: {
    runtimes: { ...runtimeForm, title: { en_US: 'Coding runtime', zh_Hans: '编程执行器', zh_Hant: '程式設計執行器' } },
    codingProject: zodToJsonSchema(codingSchema) as unknown as JsonSchemaObjectType,
    codeReview: { ...reviewForm, title: { en_US: 'Code review', zh_Hans: '代码审查' } },
    softwareDelivery: zodToJsonSchema(deliverySchema) as unknown as JsonSchemaObjectType
  }
}

/** Config stays live and scoped by the host; modules cannot read one another's settings. */
export function moduleContext<K extends keyof Config>(context: PluginContext<InputConfig>, key: K): PluginContext<Config[K]> {
  return { ...context, get app() { return context.app }, get module() { return context.module },
    config: configSchema.parse(context.config)[key],
    readConfig: async () => configSchema.parse(context.readConfig ? await context.readConfig() : context.config)[key] }
}

function catalog(value: typeof codeReview.templates): XpertTemplateCatalogProvider {
  if (!value || Array.isArray(value) || !('kind' in value) || value.kind !== 'catalog')
    throw new Error('LoopFactory SOP must provide a resolving template catalog')
  return value
}
const catalogs = [
  { key: null, provider: createAssistantTitleCatalog([template]) },
  ...(['codingProject', 'codeReview', 'softwareDelivery'] as const).map(key => ({ key, provider: catalog(modules[key].templates) }))
]
export const templates: XpertTemplateCatalogProvider = {
  kind: 'catalog',
  async listTemplates(context) {
    const result = await Promise.all(catalogs.map(({ key, provider }) => provider.listTemplates(key ? moduleContext(context, key) : context)))
    const all = result.flat(), keys = new Set<string>()
    for (const item of all) {
      if (keys.has(item.key)) throw new Error(`Duplicate LoopFactory template: ${item.key}`)
      keys.add(item.key)
    }
    return all
  },
  async resolveTemplate(context, key, locale) {
    let owner: typeof catalogs[number] | undefined
    for (const item of catalogs) {
      const scoped = item.key ? moduleContext(context, item.key) : context
      if ((await item.provider.listTemplates(scoped)).some(template => template.key === key)) {
        if (owner) throw new Error(`Duplicate LoopFactory template: ${key}`)
        owner = item
      }
    }
    if (!owner) throw new Error(`Unknown LoopFactory template: ${key}`)
    return owner.provider.resolveTemplate(owner.key ? moduleContext(context, owner.key) : context, key, locale)
  }
}

export function stopModules(context: PluginContext) {
  context.resolve<CodeReviewPlugin>(CodeReviewPlugin).onPluginDestroy()
}

/** The host preflights the root declaration. Publish every provider there, not in hidden imports. */
export function registerModules(context: PluginContext<InputConfig>): Pick<DynamicModule, 'providers' | 'controllers' | 'imports' | 'exports'> {
  const parts = [
    runtimes.register(moduleContext(context, 'runtimes')),
    codingProject.register(moduleContext(context, 'codingProject')),
    codeReview.register(moduleContext(context, 'codeReview')),
    softwareDelivery.register(moduleContext(context, 'softwareDelivery'))
  ]
  return {
    providers: [CodeReviewPlugin, ...parts.flatMap(part => [
      ...(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, part.module) as Provider[] ?? []), ...(part.providers ?? [])
    ])],
    controllers: parts.flatMap(part => Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, part.module) as Type[] ?? []),
    imports: parts.flatMap(part => Reflect.getMetadata(MODULE_METADATA.IMPORTS, part.module) as NonNullable<DynamicModule['imports']> ?? []),
    exports: parts.flatMap(part => Reflect.getMetadata(MODULE_METADATA.EXPORTS, part.module) as NonNullable<DynamicModule['exports']> ?? [])
  }
}
