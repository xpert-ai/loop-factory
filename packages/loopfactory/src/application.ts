import { createRequire } from 'node:module'
import type { ProjectHumanAccess } from '@xpert-ai/plugin-sdk'
import { plugin as codingProject } from '@loopfactory/coding-project'
import { plugin as codeReview } from '@loopfactory/code-review'
import { plugin as softwareDelivery } from '@loopfactory/software-delivery'

export const applicationName = 'loopfactory'
export const manifest = createRequire(import.meta.url)('../package.json')
const scenarioMeta = [codingProject, codeReview, softwareDelivery].map(part => part.meta.targetAppMeta?.xpert)
const contents = scenarioMeta.flatMap(meta => meta?.marketplace?.contents ?? [])
// Each module contributes settings to the same coding project.
const codingType = (meta: typeof scenarioMeta[number]) => meta?.marketplace?.contents
  ?.flatMap(item => item.type === 'app' ? item.projectTypes ?? [] : [])
  .find(type => type.key === 'coding')
const coding = codingType(codingProject.meta.targetAppMeta?.xpert)
const delivery = codingType(softwareDelivery.meta.targetAppMeta?.xpert)
if (!coding?.configuration || !delivery?.configuration) throw new Error('loopfactory_project_configuration_missing')
const { schema } = coding.configuration
export const projectTypes = [
  {
    ...coding,
    configuration: {
      ...delivery.configuration,
      schema: {
        ...schema,
        properties: { ...delivery.configuration.schema.properties, ...schema.properties }
      }
    }
  }
]
export const resources = contents.filter(item => item.type !== 'app')
export const capabilities = [...new Set(scenarioMeta.flatMap(meta => meta?.capabilities ?? []))]

// Use the same declaration as the marketplace. Unclassified and foreign projects are not selectable.
const applicationKey = manifest.name + ':' + applicationName
const registeredTypes = new Set(projectTypes.map(type => type.key))
export function belongsToApplication(project: ProjectHumanAccess): boolean {
  return project.applicationKey === applicationKey && !!project.projectTypeKey && registeredTypes.has(project.projectTypeKey)
}
