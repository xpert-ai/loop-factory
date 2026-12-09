import en from './locales/en.json' with { type: 'json' }
import zhHans from './locales/zh-Hans.json' with { type: 'json' }

export type MessageKey = keyof typeof en
const catalogs: Record<'en_US' | 'zh_Hans', Record<MessageKey, string>> = { en_US: en, zh_Hans: zhHans }

/** The host selects the request locale and falls back to English. */
export function localizedText(key: MessageKey) {
  return { en_US: catalogs.en_US[key], zh_Hans: catalogs.zh_Hans[key] }
}
