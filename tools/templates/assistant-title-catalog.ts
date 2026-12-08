import type { TXpertTeamDraft } from '@xpert-ai/contracts'
import type { XpertTemplateCatalogProvider, XpertTemplateContribution } from '@xpert-ai/plugin-sdk'

const availableLocales = ['en_US', 'zh_Hans']
const defaultLocale = 'zh_Hans'

function titleLocale(value = defaultLocale): 'en_US' | 'zh_Hans' {
  const normalized = value.replace(/-/g, '_').toLowerCase()
  return /^(zh|zh_cn|zh_sg|zh_hans(?:_.*)?)$/.test(normalized) ? 'zh_Hans' : 'en_US'
}

/** Localize titles at installation; published Assistant titles remain ordinary strings. */
export function createAssistantTitleCatalog(
  templates: XpertTemplateContribution[],
  parseDsl: (source: string) => TXpertTeamDraft = JSON.parse
): XpertTemplateCatalogProvider {
  return {
    kind: 'catalog',
    listTemplates() {
      return templates.map(({ dslContent: _dsl, export_data: _export, ...metadata }) => ({
        ...metadata, availableLocales: [...availableLocales], defaultLocale
      }))
    },
    resolveTemplate(_context, key, requestedLocale) {
      const template = templates.find(item => item.key === key)
      if (!template) throw new Error(`Unknown Assistant template: ${key}`)
      const locale = titleLocale(requestedLocale)
      const title = typeof template.title === 'object' ? template.title[locale] : undefined
      if (typeof title !== 'string' || !title.trim()) throw new Error(`Missing ${locale} title: ${key}`)
      const graph = parseDsl(template.dslContent ?? template.export_data ?? '')
      const primary = graph.nodes.find(node => node.type === 'agent' && node.key === graph.team.agent?.key)
      if (!primary || primary.type !== 'agent') throw new Error(`Missing primary Agent: ${key}`)
      graph.team.title = title
      primary.entity.title = title
      const { export_data: _export, ...metadata } = template
      return {
        ...metadata, title, locale, availableLocales: [...availableLocales], defaultLocale,
        dslContent: JSON.stringify(graph)
      }
    }
  }
}
