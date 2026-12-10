import { describe, expect, it } from 'vitest'

import {
  deriveUserNameFromEmail,
  generateSlug,
  getLegalRoutesForLocale,
  getSupportRouteForLocale,
  sanitizePlanHint,
} from './utils'

describe('generateSlug', () => {
  it('converts uppercase to lowercase', () => {
    expect(generateSlug('TOKO KOPI MANTAP')).toBe('toko-kopi-mantap')
  })

  it('converts spaces to hyphens', () => {
    expect(generateSlug('kopi susu gula aren')).toBe('kopi-susu-gula-aren')
  })

  it('strips special characters and punctuation', () => {
    expect(generateSlug('Warung Bu Ani & Pak Budi! (100% Halal)')).toBe(
      'warung-bu-ani-pak-budi-100-halal',
    )
  })

  it('collapses multiple spaces or hyphens', () => {
    expect(generateSlug('toko   ---   keren')).toBe('toko-keren')
  })

  it('trims leading and trailing hyphens', () => {
    expect(generateSlug(' -  toko berkah  - ')).toBe('toko-berkah')
  })

  it('handles empty input', () => {
    expect(generateSlug('')).toBe('')
  })
})

describe('deriveUserNameFromEmail', () => {
  it('extracts and cleans the local-part before @', () => {
    expect(deriveUserNameFromEmail('budi@kopisenja.id')).toBe('budi')
    expect(deriveUserNameFromEmail('  andi.wijaya+toko@example.com  ')).toBe('andi.wijaya+toko')
  })

  it('falls back to Merchant when local-part or email is empty', () => {
    expect(deriveUserNameFromEmail('')).toBe('Merchant')
    expect(deriveUserNameFromEmail('   ')).toBe('Merchant')
    expect(deriveUserNameFromEmail('@example.com')).toBe('Merchant')
    expect(deriveUserNameFromEmail('   @example.com')).toBe('Merchant')
  })
})

describe('sanitizePlanHint', () => {
  it('accepts valid registerable plans and normalizes casing and whitespace', () => {
    expect(sanitizePlanHint('instan')).toBe('instan')
    expect(sanitizePlanHint('PRO_BASIC')).toBe('pro_basic')
    expect(sanitizePlanHint('  pro_advanced  ')).toBe('pro_advanced')
    expect(sanitizePlanHint(['pro_basic', 'instan'])).toBe('pro_basic')
  })

  it('returns null for enterprise, invalid, or missing plan values without throwing', () => {
    expect(sanitizePlanHint('enterprise')).toBeNull()
    expect(sanitizePlanHint('unknown-plan')).toBeNull()
    expect(sanitizePlanHint('')).toBeNull()
    expect(sanitizePlanHint(null)).toBeNull()
    expect(sanitizePlanHint(undefined)).toBeNull()
    expect(sanitizePlanHint([])).toBeNull()
  })
})

describe('getLegalRoutesForLocale', () => {
  it('returns root legal routes for Indonesian locale and prefixed routes for English', () => {
    expect(getLegalRoutesForLocale('id')).toEqual({
      privacyHref: '/privacy',
      termsHref: '/terms',
    })
    expect(getLegalRoutesForLocale('en')).toEqual({
      privacyHref: '/en/privacy',
      termsHref: '/en/terms',
    })
  })
})

describe('getSupportRouteForLocale', () => {
  it('returns /help for Indonesian and /en/help for English', () => {
    expect(getSupportRouteForLocale('id')).toBe('/help')
    expect(getSupportRouteForLocale('en')).toBe('/en/help')
  })
})
