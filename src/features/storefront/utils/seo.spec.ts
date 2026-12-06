import type { Tenant } from '@/db/schema/auth'

import { describe, expect, it, vi } from 'vitest'

import { env } from '@/lib/env'

import { buildLocalBusinessJsonLd, buildSiteMetadata, getLocalBusinessType } from './seo'

vi.mock('server-only', () => ({}))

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
  googlePlaceId: null,
  googlePlaceTypes: null,
  logo: null,
  metadata: null,
  packageTier: 'starter',
  phone: '081234567890',
  siteActiveUntil: null,
  slug: 'toko-keren',
  status: 'published',
  timeZone: 'Asia/Jakarta',
  transactionIntent: 'direct_order',
  updatedAt: new Date('2025-01-01T00:00:00Z'),
  operatingHours: {
    isOpen: true,
    raw: '09:00 - 21:00',
    schedules: [
      { close: '21:00', day: 'monday', isClosed: false, open: '09:00' },
      { close: '21:00', day: 'tuesday', isClosed: false, open: '09:00' },
      { close: '21:00', day: 'wednesday', isClosed: false, open: '09:00' },
      { close: '21:00', day: 'thursday', isClosed: false, open: '09:00' },
      { close: '21:00', day: 'friday', isClosed: false, open: '09:00' },
      { close: '22:00', day: 'saturday', isClosed: false, open: '10:00' },
      { close: '', day: 'sunday', isClosed: true, open: '' },
    ],
  },
}

describe('SEO Domain Module (seo.ts)', () => {
  describe('getLocalBusinessType', () => {
    it('resolves exact Schema.org @type across all 5 Business Type groups and 22 presets', () => {
      const expectedMappings = [
        // fnb (7)
        { businessType: 'fnb', category: 'Coffee Shop & Roastery', expected: 'CafeOrCoffeeShop' },
        { businessType: 'fnb', category: 'Bakery, Pastry & Dessert', expected: 'Bakery' },
        { businessType: 'fnb', category: 'Fast Food & Takeaway', expected: 'FastFoodRestaurant' },
        { businessType: 'fnb', category: 'Full-Service Restaurant', expected: 'Restaurant' },
        { businessType: 'fnb', category: 'Fine Dining & Buffet', expected: 'Restaurant' },
        { businessType: 'fnb', category: 'Bar, Lounge & Winery', expected: 'BarOrPub' },
        { businessType: 'fnb', category: 'Catering & Meal Prep', expected: 'FoodEstablishment' },
        // beauty_wellness (5)
        {
          businessType: 'beauty_wellness',
          category: 'Hair Salon & Barbershop',
          expected: 'HairSalon',
        },
        {
          businessType: 'beauty_wellness',
          category: 'Beauty Salon & Skincare',
          expected: 'BeautySalon',
        },
        {
          businessType: 'beauty_wellness',
          category: 'Spa, Massage & Wellness',
          expected: 'DaySpa',
        },
        {
          businessType: 'beauty_wellness',
          category: 'Clinic & Healthcare',
          expected: 'MedicalClinic',
        },
        {
          businessType: 'beauty_wellness',
          category: 'Fitness, Gym & Yoga Studio',
          expected: 'ExerciseGym',
        },
        // services (4)
        {
          businessType: 'services',
          category: 'Custom Interior & Renovation',
          expected: 'HomeAndConstructionBusiness',
        },
        {
          businessType: 'services',
          category: 'Professional, B2B & Agency',
          expected: 'ProfessionalService',
        },
        {
          businessType: 'services',
          category: 'Automotive & Equipment Services',
          expected: 'AutoRepair',
        },
        {
          businessType: 'services',
          category: 'Laundry, Pet & Childcare',
          expected: 'LocalBusiness',
        },
        // hospitality (2)
        {
          businessType: 'hospitality',
          category: 'Boutique Hotel & Villa',
          expected: 'LodgingBusiness',
        },
        {
          businessType: 'hospitality',
          category: 'Event, Wedding & Entertainment Venue',
          expected: 'EventVenue',
        },
        // retail (4)
        {
          businessType: 'retail',
          category: 'Fashion, Beauty & Lifestyle Retail',
          expected: 'Store',
        },
        {
          businessType: 'retail',
          category: 'Grocery, Pharmacy & Daily Needs',
          expected: 'Store',
        },
        {
          businessType: 'retail',
          category: 'Electronics, Home & Hobby Retail',
          expected: 'Store',
        },
        {
          businessType: 'retail',
          category: 'Wholesale, Vehicles & Building Materials',
          expected: 'Store',
        },
      ] as const

      for (const { businessType, category, expected } of expectedMappings) {
        expect(getLocalBusinessType({ businessType, category })).toBe(expected)
      }
    })

    it('refines broad preset Schema.org types using googlePlaceTypes when businessType is set', () => {
      expect(
        getLocalBusinessType({
          businessType: 'retail',
          category: 'Fashion, Beauty & Lifestyle Retail',
          googlePlaceTypes: { primaryType: 'clothing_store', types: ['clothing_store', 'store'] },
        }),
      ).toBe('ClothingStore')
      expect(
        getLocalBusinessType({
          businessType: 'retail',
          category: 'Grocery, Pharmacy & Daily Needs',
          googlePlaceTypes: { primaryType: 'pharmacy', types: ['pharmacy', 'health', 'store'] },
        }),
      ).toBe('Pharmacy')
      expect(
        getLocalBusinessType({
          businessType: 'retail',
          category: 'Electronics, Home & Hobby Retail',
          googlePlaceTypes: {
            primaryType: 'electronics_store',
            types: ['electronics_store', 'store'],
          },
        }),
      ).toBe('ElectronicsStore')
      expect(
        getLocalBusinessType({
          businessType: 'beauty_wellness',
          category: 'Clinic & Healthcare',
          googlePlaceTypes: { primaryType: 'dental_clinic', types: ['dental_clinic', 'dentist'] },
        }),
      ).toBe('Dentist')
      expect(
        getLocalBusinessType({
          businessType: 'hospitality',
          category: 'Boutique Hotel & Villa',
          googlePlaceTypes: { primaryType: 'hotel', types: ['hotel', 'lodging'] },
        }),
      ).toBe('Hotel')
      expect(
        getLocalBusinessType({
          businessType: 'services',
          category: 'Laundry, Pet & Childcare',
          googlePlaceTypes: { primaryType: 'laundry', types: ['laundry'] },
        }),
      ).toBe('DryCleaningOrLaundry')
    })

    it('falls back to googlePlaceTypes or businessType group default when category is unrecognized', () => {
      expect(
        getLocalBusinessType({
          businessType: 'fnb',
          category: null,
          googlePlaceTypes: {
            primaryType: 'indonesian_restaurant',
            types: ['indonesian_restaurant', 'restaurant', 'food'],
          },
        }),
      ).toBe('Restaurant')
      expect(
        getLocalBusinessType({
          businessType: 'fnb',
          category: 'Fast Food & Takeaway',
          googlePlaceTypes: { primaryType: 'restaurant', types: ['restaurant', 'food'] },
        }),
      ).toBe('FastFoodRestaurant')
      expect(getLocalBusinessType({ businessType: 'fnb', category: 'Custom FnB' })).toBe(
        'FoodEstablishment',
      )
      expect(
        getLocalBusinessType({ businessType: 'beauty_wellness', category: 'Custom Beauty' }),
      ).toBe('HealthAndBeautyBusiness')
      expect(getLocalBusinessType({ businessType: 'services', category: 'Custom Service' })).toBe(
        'LocalBusiness',
      )
      expect(
        getLocalBusinessType({ businessType: 'hospitality', category: 'Custom Hospitality' }),
      ).toBe('LodgingBusiness')
      expect(getLocalBusinessType({ businessType: 'retail', category: 'Custom Retail' })).toBe(
        'Store',
      )
    })

    it('falls back to LocalBusiness when businessType is null (Other)', () => {
      expect(getLocalBusinessType({ businessType: null, category: 'Other' })).toBe('LocalBusiness')
      expect(
        getLocalBusinessType({
          businessType: null,
          category: 'Other',
          googlePlaceTypes: { primaryType: 'restaurant', types: ['restaurant'] },
        }),
      ).toBe('LocalBusiness')
      expect(getLocalBusinessType({})).toBe('LocalBusiness')
    })
  })

  describe('buildLocalBusinessJsonLd', () => {
    it('generates valid schema.org LocalBusiness JSON-LD with LocalBusiness fallback for businessType null', () => {
      const jsonLd = buildLocalBusinessJsonLd(baseMockTenant)

      expect(jsonLd['@context']).toBe('https://schema.org')
      expect(jsonLd['@type']).toBe('LocalBusiness')
      expect(jsonLd.name).toBe('Toko Keren')
      expect(jsonLd.telephone).toBe('081234567890')
      expect(jsonLd.url).toBe(
        `https://${env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'}/toko-keren`,
      )
      expect(jsonLd.address['@type']).toBe('PostalAddress')
      expect(jsonLd.address.addressLocality).toBe('Jakarta')
      expect(jsonLd.hasMap).toBe('https://maps.google.com/?q=test')
    })

    it('derives preset and googlePlaceTypes Schema.org @type in JSON-LD', () => {
      const fnbTenant: Tenant = {
        ...baseMockTenant,
        name: 'Kopi Senja',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
      }
      const retailClothingTenant: Tenant = {
        ...baseMockTenant,
        name: 'Distro Keren',
        businessType: 'retail',
        category: 'Fashion, Beauty & Lifestyle Retail',
        googlePlaceTypes: { primaryType: 'clothing_store', types: ['clothing_store', 'store'] },
      }

      expect(buildLocalBusinessJsonLd(fnbTenant)['@type']).toBe('CafeOrCoffeeShop')
      expect(buildLocalBusinessJsonLd(retailClothingTenant)['@type']).toBe('ClothingStore')
    })

    it('localizes fallback description in Indonesian and English', () => {
      const idJsonLd = buildLocalBusinessJsonLd(baseMockTenant, undefined, {
        locale: 'id',
      })
      const enJsonLd = buildLocalBusinessJsonLd(baseMockTenant, undefined, {
        locale: 'en',
      })

      expect(idJsonLd.description).toBe('Website resmi Toko Keren')
      expect(enJsonLd.description).toBe('Official storefront of Toko Keren')
    })

    it('derives openingHoursSpecification directly from schedules and falls back to raw when schedules are absent', () => {
      const jsonLd = buildLocalBusinessJsonLd(baseMockTenant)
      expect(jsonLd.openingHoursSpecification).toEqual([
        {
          '@type': 'OpeningHoursSpecification',
          closes: '21:00',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          opens: '09:00',
        },
        {
          '@type': 'OpeningHoursSpecification',
          closes: '22:00',
          dayOfWeek: ['Saturday'],
          opens: '10:00',
        },
      ])

      const rawFallbackTenant: Tenant = {
        ...baseMockTenant,
        operatingHours: { raw: 'Mon-Sun 08:00 - 20:00' },
      }
      const rawJsonLd = buildLocalBusinessJsonLd(rawFallbackTenant)
      expect(rawJsonLd.openingHoursSpecification).toBeUndefined()
      expect(rawJsonLd.openingHours).toBe('Mon-Sun 08:00 - 20:00')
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

    it('extracts tagline and metadata from modern 3-region storefront_footer and hero blocks', () => {
      const modernConfig = {
        id: 'cfg-modern-1',
        organizationId: baseMockTenant.id,
        status: 'published' as const,
        theme: { layoutId: 'roast-craft', themeColor: '#C6936B' },
        updatedAt: new Date('2025-01-01T00:00:00Z'),
        blocks: [
          {
            id: 'blk-hero',
            type: 'hero' as const,
            isVisible: true,
            region: 'sections' as const,
            sortOrder: 1,
            content: {
              heroImageUrl: 'https://cdn.example.com/hero.jpg',
              subtitle: 'Modern Roast Craft Subtitle',
              title: 'Toko Keren',
            },
          },
          {
            id: 'blk-footer',
            type: 'storefront_footer' as const,
            isVisible: true,
            region: 'footer' as const,
            sortOrder: 1,
            content: {
              tagline: 'Crafted daily in Jakarta',
            },
          },
        ],
      }

      const metadata = buildSiteMetadata(baseMockTenant, modernConfig)
      expect(metadata.description).toBe('Crafted daily in Jakarta')
      expect(metadata.openGraph?.images).toEqual([
        {
          alt: 'Toko Keren',
          height: 630,
          url: 'https://cdn.example.com/hero.jpg',
          width: 1200,
        },
      ])

      const jsonLd = buildLocalBusinessJsonLd(baseMockTenant, modernConfig)
      expect(jsonLd.description).toBe('Crafted daily in Jakarta')
    })
  })
})
