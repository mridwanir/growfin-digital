import type { Tenant } from '@/db/schema/auth'

import { describe, expect, it } from 'vitest'

import { env } from '@/lib/env'

import { buildLocalBusinessJsonLd, buildSiteMetadata, getLocalBusinessType } from './seo'

const baseMockTenant: Tenant = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Toko Keren',
  address: 'Jl. Sudirman No. 1',
  businessType: null,
  category: 'Fashion & Retail',
  city: 'Jakarta',
  createdAt: new Date('2025-01-01T00:00:00Z'),
  customDomain: null,
  defaultLocale: 'id',
  domainActiveUntil: null,
  googleMapsUrl: 'https://maps.google.com/?q=test',
  logo: null,
  metadata: null,
  packageTier: 'starter',
  phone: '081234567890',
  siteActiveUntil: null,
  slug: 'toko-keren',
  status: 'published',
  transactionIntent: 'direct_order',
  updatedAt: new Date('2025-01-01T00:00:00Z'),
  operatingHours: {
    closeTime: '21:00',
    isOpen: true,
    openTime: '09:00',
    raw: '09:00 - 21:00',
  },
}

describe('SEO Domain Module (seo.ts)', () => {
  describe('getLocalBusinessType', () => {
    it('returns Store for retail archetype', () => {
      expect(getLocalBusinessType('Clothing & Apparel', 'retail')).toBe('Store')
      expect(getLocalBusinessType('Cafe & Coffee', 'retail')).toBe('Store')
    })

    it('returns specific business types for fnb archetype', () => {
      expect(getLocalBusinessType('cafe & roastery', 'fnb')).toBe('CafeOrCoffeeShop')
      expect(getLocalBusinessType('kopi susu kekinian', 'fnb')).toBe('CafeOrCoffeeShop')
      expect(getLocalBusinessType('bakery and pastry', 'fnb')).toBe('Bakery')
      expect(getLocalBusinessType('roti bakar premium', 'fnb')).toBe('Bakery')
      expect(getLocalBusinessType('restoran nusantara', 'fnb')).toBe('Restaurant')
    })

    it('defaults archetype to retail when omitted', () => {
      expect(getLocalBusinessType('Cafe')).toBe('Store')
    })
  })

  describe('buildLocalBusinessJsonLd', () => {
    it('generates valid schema.org LocalBusiness JSON-LD with archetype parameter', () => {
      const jsonLd = buildLocalBusinessJsonLd(baseMockTenant, 'retail')

      expect(jsonLd['@context']).toBe('https://schema.org')
      expect(jsonLd['@type']).toBe('Store')
      expect(jsonLd.name).toBe('Toko Keren')
      expect(jsonLd.telephone).toBe('081234567890')
      expect(jsonLd.url).toBe(
        `https://${env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'}/toko-keren`,
      )
      expect(jsonLd.address['@type']).toBe('PostalAddress')
      expect(jsonLd.address.addressLocality).toBe('Jakarta')
      expect(jsonLd.hasMap).toBe('https://maps.google.com/?q=test')
    })

    it('uses fnb archetype to resolve restaurant type in JSON-LD', () => {
      const fnbTenant: Tenant = {
        ...baseMockTenant,
        name: 'Kopi Senja',
        category: 'Kopi & Cafe',
      }
      const jsonLd = buildLocalBusinessJsonLd(fnbTenant, 'fnb')

      expect(jsonLd['@type']).toBe('CafeOrCoffeeShop')
    })

    it('defaults archetype to retail if not specified', () => {
      const jsonLd = buildLocalBusinessJsonLd(baseMockTenant)
      expect(jsonLd['@type']).toBe('Store')
    })

    it('localizes fallback description in Indonesian and English', () => {
      const idJsonLd = buildLocalBusinessJsonLd(baseMockTenant, 'retail', undefined, {
        locale: 'id',
      })
      const enJsonLd = buildLocalBusinessJsonLd(baseMockTenant, 'retail', undefined, {
        locale: 'en',
      })

      expect(idJsonLd.description).toBe('Website resmi Toko Keren')
      expect(enJsonLd.description).toBe('Official storefront of Toko Keren')
    })
  })

  describe('buildSiteMetadata', () => {
    it('emits Indonesian metadata by default with id_ID OpenGraph locale, unprefixed canonical, and no hreflang', () => {
      const metadata = buildSiteMetadata(baseMockTenant)
      const expectedCanonical = `https://${env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'}/toko-keren`

      expect(metadata.title).toEqual({
        default: 'Toko Keren | Website Resmi',
        template: '%s | Toko Keren',
      })
      expect(metadata.description).toBe(
        'Website resmi Toko Keren. Temukan informasi, produk, promo, dan layanan terbaik kami di sini.',
      )
      expect(metadata.openGraph?.locale).toBe('id_ID')
      expect(metadata.openGraph?.title).toBe('Toko Keren | Website Resmi')
      expect(metadata.twitter?.title).toBe('Toko Keren | Website Resmi')
      expect(metadata.alternates?.canonical).toBe(expectedCanonical)
      expect(metadata.alternates?.languages).toBeUndefined()
    })

    it('emits English metadata with en_US OpenGraph locale and single unprefixed canonical when locale is en', () => {
      const customDomainTenant: Tenant = {
        ...baseMockTenant,
        customDomain: 'tokokeren.id',
      }
      const metadata = buildSiteMetadata(customDomainTenant, undefined, { locale: 'en' })

      expect(metadata.title).toEqual({
        default: 'Toko Keren | Official Website',
        template: '%s | Toko Keren',
      })
      expect(metadata.description).toBe(
        'Official storefront of Toko Keren. Discover our products, offers, and services here.',
      )
      expect(metadata.openGraph?.locale).toBe('en_US')
      expect(metadata.openGraph?.title).toBe('Toko Keren | Official Website')
      expect(metadata.twitter?.title).toBe('Toko Keren | Official Website')
      expect(metadata.alternates?.canonical).toBe('https://tokokeren.id')
      expect(metadata.alternates?.languages).toBeUndefined()
    })

    it('falls back to tenant.defaultLocale when options.locale is omitted', () => {
      const tenantWithLocale = { ...baseMockTenant, defaultLocale: 'en' as const }
      const metadata = buildSiteMetadata(tenantWithLocale)

      expect(metadata.openGraph?.locale).toBe('en_US')
      expect(metadata.title).toEqual({
        default: 'Toko Keren | Official Website',
        template: '%s | Toko Keren',
      })
    })
  })
})
