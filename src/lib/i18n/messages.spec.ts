import type { AppLocale, AppMessages } from './messages'

import { getTranslations } from 'next-intl/server'
import { describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
  resolveTenantLocale,
  SUPPORTED_LOCALES,
  toIntlLocale,
  toOpenGraphLocale,
} from './locales'
import { createLocaleTranslator, enMessages, getMessagesForLocale, idMessages } from './messages'

vi.mock('server-only', () => ({}))

const EXPECTED_NAMESPACES = [
  'common',
  'marketing',
  'auth',
  'dashboard',
  'catalog',
  'editor',
  'billing',
  'storefront',
] as const

function collectLeafEntries(
  obj: Record<string, unknown>,
  prefix = '',
): Array<[key: string, value: string]> {
  const entries: Array<[string, string]> = []
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      entries.push([path, value])
    } else if (typeof value === 'number') {
      entries.push([path, String(value)])
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        const itemPath = `${path}[${index}]`
        if (typeof item === 'string' || typeof item === 'number') {
          entries.push([itemPath, String(item)])
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          entries.push(...collectLeafEntries(item as Record<string, unknown>, itemPath))
        } else {
          throw new Error(`Unexpected array element at ${itemPath}: ${typeof item}`)
        }
      })
    } else if (value && typeof value === 'object') {
      entries.push(...collectLeafEntries(value as Record<string, unknown>, path))
    } else {
      throw new Error(`Unexpected non-string/non-object value at ${path}: ${typeof value}`)
    }
  }
  return entries.sort(([a], [b]) => a.localeCompare(b))
}

function extractIcuPlaceholders(template: string): string[] {
  const stripped = template.replace(/''/g, '').replace(/'[{}]/g, '')
  const names = new Set<string>()
  let depth = 0
  let start = -1

  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i]
    if (ch === '{') {
      if (depth === 0) start = i + 1
      depth += 1
    } else if (ch === '}') {
      depth -= 1
      if (depth === 0 && start !== -1) {
        const argName = stripped.slice(start, i).split(',')[0]?.trim()
        if (argName) names.add(argName)
        start = -1
      }
    }
  }

  return [...names].sort()
}

describe('i18n locale configuration', () => {
  it('exports supported locales, default locale, and NEXT_LOCALE cookie name', () => {
    expect(SUPPORTED_LOCALES).toEqual(['id', 'en'])
    expect(DEFAULT_LOCALE).toBe('id')
    expect(NEXT_LOCALE_COOKIE).toBe('NEXT_LOCALE')
  })

  it('validates and resolves supported locales with id fallback', () => {
    expect(isSupportedLocale('id')).toBe(true)
    expect(isSupportedLocale('en')).toBe(true)
    expect(isSupportedLocale('fr')).toBe(false)
    expect(isSupportedLocale(null)).toBe(false)
    expect(isSupportedLocale(undefined)).toBe(false)

    expect(resolveSupportedLocale('id')).toBe('id')
    expect(resolveSupportedLocale('en')).toBe('en')
    expect(resolveSupportedLocale('EN')).toBe('id')
    expect(resolveSupportedLocale('fr')).toBe('id')
    expect(resolveSupportedLocale(undefined)).toBe('id')
  })

  it('maps locales to OpenGraph and Intl locale tags', () => {
    expect(toOpenGraphLocale('id')).toBe('id_ID')
    expect(toOpenGraphLocale('en')).toBe('en_US')
    expect(toIntlLocale('id')).toBe('id-ID')
    expect(toIntlLocale('en')).toBe('en-US')
  })

  it('resolves tenant locale from defaultLocale with optional explicit override', () => {
    expect(resolveTenantLocale(null)).toBe('id')
    expect(resolveTenantLocale(undefined)).toBe('id')
    expect(resolveTenantLocale({ defaultLocale: 'en' })).toBe('en')
    expect(resolveTenantLocale({ defaultLocale: 'fr' })).toBe('id')
    expect(resolveTenantLocale({ defaultLocale: 'en' }, 'id')).toBe('id')
  })
})

describe('i18n message catalogs', () => {
  it('includes all eight required namespaces in both id and en', () => {
    expect(Object.keys(idMessages).sort()).toEqual([...EXPECTED_NAMESPACES].sort())
    expect(Object.keys(enMessages).sort()).toEqual([...EXPECTED_NAMESPACES].sort())
  })

  it('maintains recursive key parity and non-empty strings across id and en', () => {
    for (const namespace of EXPECTED_NAMESPACES) {
      const idEntries = collectLeafEntries(idMessages[namespace] as Record<string, unknown>)
      const enEntries = collectLeafEntries(enMessages[namespace] as Record<string, unknown>)

      expect(idEntries.length).toBeGreaterThan(0)
      expect(idEntries.map(([key]) => key)).toEqual(enEntries.map(([key]) => key))

      for (const [key, value] of idEntries) {
        expect(value.trim(), `Empty id value for ${namespace}.${key}`).not.toBe('')
      }
      for (const [key, value] of enEntries) {
        expect(value.trim(), `Empty en value for ${namespace}.${key}`).not.toBe('')
      }
    }
  })

  it('maintains identical ICU placeholder sets between id and en for every key', () => {
    for (const namespace of EXPECTED_NAMESPACES) {
      const idMap = new Map(collectLeafEntries(idMessages[namespace] as Record<string, unknown>))
      const enMap = new Map(collectLeafEntries(enMessages[namespace] as Record<string, unknown>))

      for (const [key, idTemplate] of idMap) {
        const enTemplate = enMap.get(key)
        expect(enTemplate).toBeDefined()
        expect(
          extractIcuPlaceholders(idTemplate),
          `ICU placeholder mismatch at ${namespace}.${key}`,
        ).toEqual(extractIcuPlaceholders(enTemplate as string))
      }
    }
  })

  it('resolves messages and formats ICU placeholders via createLocaleTranslator', () => {
    const idTranslator = createLocaleTranslator('id', 'storefront')
    const enTranslator = createLocaleTranslator('en', 'storefront')

    expect(idTranslator('whatsapp.greeting', { tenantName: 'Kopi Senja' })).toBe(
      'Halo Kopi Senja, saya ingin memesan:',
    )
    expect(enTranslator('whatsapp.greeting', { tenantName: 'Kopi Senja' })).toBe(
      'Hello Kopi Senja, I would like to order:',
    )
    expect(getMessagesForLocale('id')).toBe(idMessages)
    expect(getMessagesForLocale('en')).toBe(enMessages)
  })

  it('enforces AppConfig type safety at compile time', () => {
    const validLocale: AppLocale = 'id'
    const validMessages: AppMessages = getMessagesForLocale(validLocale)
    expect(validMessages.common.actions.save).toBe('Simpan')

    // @ts-expect-error -- invalid locale rejected by AppLocale / AppConfig
    const invalidLocale: AppLocale = 'fr'
    void invalidLocale

    const t = createLocaleTranslator('id', 'storefront')
    expect(t('whatsapp.greeting', { tenantName: 'Kopi Senja' })).toContain('Kopi Senja')

    // @ts-expect-error -- unknown key rejected at compile time
    void (() => t('nonexistent.key'))

    // @ts-expect-error -- mismatched ICU placeholder name rejected at compile time
    void (() => t('whatsapp.greeting', { storeName: 'Kopi Senja' }))

    // @ts-expect-error -- unknown namespace rejected by next-intl AppConfig augmentation
    void (() => getTranslations({ locale: 'id', namespace: 'unknownNamespace' }))

    void (async () => {
      const serverT = await getTranslations({ locale: 'id', namespace: 'storefront' })
      // @ts-expect-error -- mismatched ICU placeholder rejected on next-intl getTranslations
      serverT('whatsapp.greeting', { wrongParam: 'Kopi Senja' })
    })
  })
})
