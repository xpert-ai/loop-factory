import { createRequire } from 'node:module'
import type { ProjectHumanAccess } from '@xpert-ai/plugin-sdk'
import { plugin as codingProject } from '@loopfactory/coding-project'
import { plugin as codeReview } from '@loopfactory/code-review'
import { plugin as softwareDelivery } from '@loopfactory/software-delivery'

export const applicationName = 'loopfactory'
export const manifest = createRequire(import.meta.url)('../package.json')
const scenarioMeta = [codingProject, codeReview, softwareDelivery].map(part => part.meta.targetAppMeta?.xpert)
const contents = scenarioMeta.flatMap(meta => meta?.marketplace?.contents ?? [])
export const projectTypes = contents.flatMap(item => item.type === 'app' ? item.projectTypes ?? [] : [])
export const resources = contents.filter(item => item.type !== 'app')
export const capabilities = [...new Set(scenarioMeta.flatMap(meta => meta?.capabilities ?? []))]

// Use the same declaration as the marketplace. Unclassified and foreign projects are not selectable.
const applicationKey = manifest.name + ':' + applicationName
const registeredTypes = new Set(projectTypes.map(type => type.key))
export function belongsToApplication(project: ProjectHumanAccess): boolean {
  return project.applicationKey === applicationKey && !!project.projectTypeKey && registeredTypes.has(project.projectTypeKey)
}
