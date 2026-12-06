import type { GeneratedSeed } from './server'

import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import * as clientIndex from './index'
import {
  buildDefaultStorefrontConfigs,
  buildOpenAiSeedPrompt,
  classifyGooglePlaceTypes,
  ENTERPRISE_PLACE_FIELD_MASK,
  generateCategorySlug,
  generatedSeedSchema,
  generatedWebsiteSchema,
  generateRequestSchema,
  generateTenantSlug,
  lookupGoogleMapsBusiness,
  mapGooglePlaceToProfile,
  OPENAI_RESPONSES_API_URL,
  parseGoogleMapsInput,
  resolveMapsLinkInputSchema,
  ROAST_CRAFT_DEFAULTS,
  slugAvailabilityQuerySchema,
  STOREFRONT_SEED_JSON_SCHEMA,
  validateGeneratedSeedForIntent,
} from './server'

vi.mock('server-only', () => ({}))

function createValidSeed(): GeneratedSeed {
  return {
    heroSubtitle: 'Racikan kopi lokal terbaik di jantung Bandung.',
    heroTitle: 'Kopi Senja Nusantara',
    tagline: 'Seduhan hangat setiap hari',
    categories: [
      { name: 'Kopi Signature', sortOrder: 0 },
      { name: 'Camilan', sortOrder: 1 },
    ],
    products: [
      {
        name: 'Es Kopi Susu Gula Aren',
        basePrice: 22000,
        categoryName: 'Kopi Signature',
        description: 'Espresso arabika dengan susu segar dan gula aren.',
        duration: null,
        originalPrice: 25000,
        variants: [
          {
            name: 'Ukuran',
            required: true,
            options: [
              { label: 'Regular', priceModifier: 0 },
              { label: 'Large', priceModifier: 5000 },
            ],
          },
        ],
      },
      {
        name: 'Americano Dingin',
        basePrice: 18000,
        categoryName: 'Kopi Signature',
        description: 'Double shot espresso dengan air dingin.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
      {
        name: 'Matcha Latte',
        basePrice: 26000,
        categoryName: 'Kopi Signature',
        description: 'Matcha pilihan dengan susu creamy.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
      {
        name: 'Croissant Mentega',
        basePrice: 24000,
        categoryName: 'Camilan',
        description: 'Pastry renyah dipanggang segar setiap pagi.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
    ],
  }
}

describe('Generator feature slice - domain unit logic', () => {
  describe('generateTenantSlug', () => {
    it('creates URL-friendly slugs from business names with random suffixes', () => {
      const slug = generateTenantSlug('Kopi & Roti Bakar 88!')
      expect(slug).toMatch(/^kopi-roti-bakar-88-[a-z0-9]{5}$/)
    })

    it('falls back to store if name contains no alphanumeric characters', () => {
      const slug = generateTenantSlug('!!!')
      expect(slug).toMatch(/^store-[a-z0-9]{5}$/)
    })
  })

  describe('generateCategorySlug', () => {
    it('creates slug from category name or fallback to index', () => {
      expect(generateCategorySlug('Makanan Ringan', 0)).toBe('makanan-ringan')
      expect(generateCategorySlug('!!!', 2)).toBe('category-3')
    })
  })

  describe('generateRequestSchema', () => {
    it('defaults replaceEmptyOnly to true when given an empty payload', () => {
      const parsed = generateRequestSchema.parse({})
      expect(parsed).toEqual({
        replaceEmptyOnly: true,
      })
    })

    it('accepts explicit replaceEmptyOnly and contentLanguage values', () => {
      const parsed = generateRequestSchema.parse({
        contentLanguage: 'en',
        replaceEmptyOnly: false,
      })
      expect(parsed).toEqual({
        contentLanguage: 'en',
        replaceEmptyOnly: false,
      })
    })

    it('rejects unsupported contentLanguage or non-boolean replaceEmptyOnly', () => {
      expect(generateRequestSchema.safeParse({ contentLanguage: 'fr' }).success).toBe(false)
      expect(generateRequestSchema.safeParse({ replaceEmptyOnly: 'false' }).success).toBe(false)
    })
  })

  describe('buildDefaultStorefrontConfigs and ROAST_CRAFT_DEFAULTS', () => {
    it('builds matching draft and published Roast Craft configs without Storefront Chrome headings or reviews', () => {
      expect(ROAST_CRAFT_DEFAULTS).toEqual({
        fontFamily: 'font-sans',
        layoutId: 'roast-craft',
        themeColor: '#C6936B',
        colorPalette: {
          accent: '#C6936B',
          background: '#FBF8F3',
          foreground: '#110D0A',
          primary: '#110D0A',
          secondary: '#C6936B',
        },
      })

      const configs = buildDefaultStorefrontConfigs({
        heroSubtitle: 'Fresh single-origin brews',
        heroTitle: 'Kopi Senja',
        tagline: 'Roasted in Bandung',
      })

      expect(configs).toHaveLength(2)
      expect(configs.map(c => c.status).sort()).toEqual(['draft', 'published'])

      for (const config of configs) {
        expect(config.theme).toEqual(ROAST_CRAFT_DEFAULTS)
        expect(config.sections.map(s => [s.region, s.type, s.sortOrder])).toEqual([
          ['header', 'announcement_bar', 1],
          ['header', 'header_nav', 2],
          ['sections', 'hero', 1],
          ['sections', 'featured_categories', 2],
          ['sections', 'catalog_grid', 3],
          ['sections', 'story', 4],
          ['sections', 'gallery', 5],
          ['sections', 'operating_hours', 6],
          ['sections', 'reviews', 7],
          ['footer', 'storefront_footer', 1],
          ['footer', 'whatsapp_button', 2],
        ])
        expect(config.sections.find(s => s.type === 'hero')?.content).toEqual({
          showOperationalBadge: true,
          subtitle: 'Fresh single-origin brews',
          title: 'Kopi Senja',
        })
        expect(config.sections.find(s => s.type === 'catalog_grid')?.content).toEqual({
          cols: 3,
          showCategoryBar: true,
          showSearch: true,
        })
        expect(config.sections.find(s => s.type === 'reviews')?.content).toEqual({})
        expect(config.sections.find(s => s.type === 'gallery')?.content).toEqual({})
        expect(config.sections.find(s => s.type === 'operating_hours')?.content).toEqual({})
        expect(config.sections.find(s => s.type === 'storefront_footer')?.content).toEqual({
          tagline: 'Roasted in Bandung',
        })
      }
    })

    it('omits hero and footer copy cleanly when heroCopy is omitted', () => {
      const configs = buildDefaultStorefrontConfigs()
      for (const config of configs) {
        expect(config.sections.find(s => s.type === 'hero')?.content).toEqual({
          showOperationalBadge: true,
        })
        expect(config.sections.find(s => s.type === 'storefront_footer')?.content).toEqual({})
        for (const section of config.sections) {
          expect(section.content).not.toHaveProperty('title')
          expect(section.content).not.toHaveProperty('subtitle')
          expect(section.content).not.toHaveProperty('tagline')
        }
      }
    })
  })

  describe('generatedSeedSchema', () => {
    it('accepts valid seed with 2-4 categories, 4-6 products, integer IDR pricing, and 0-modifier base option', () => {
      const parsed = generatedSeedSchema.parse(createValidSeed())
      expect(parsed.categories).toHaveLength(2)
      expect(parsed.products).toHaveLength(4)
      expect(parsed.products[0].basePrice).toBe(22000)
    })

    it('rejects fewer than 2 or more than 4 categories', () => {
      const tooFew = createValidSeed()
      tooFew.categories = [{ name: 'Kopi', sortOrder: 0 }]
      expect(generatedSeedSchema.safeParse(tooFew).success).toBe(false)

      const tooMany = createValidSeed()
      tooMany.categories = [
        { name: 'A', sortOrder: 0 },
        { name: 'B', sortOrder: 1 },
        { name: 'C', sortOrder: 2 },
        { name: 'D', sortOrder: 3 },
        { name: 'E', sortOrder: 4 },
      ]
      expect(generatedSeedSchema.safeParse(tooMany).success).toBe(false)
    })

    it('rejects fewer than 4 or more than 6 products', () => {
      const tooFew = createValidSeed()
      tooFew.products = tooFew.products.slice(0, 3)
      expect(generatedSeedSchema.safeParse(tooFew).success).toBe(false)

      const tooMany = createValidSeed()
      tooMany.products = [
        ...tooMany.products,
        { ...tooMany.products[1], name: 'Extra 1' },
        { ...tooMany.products[1], name: 'Extra 2' },
        { ...tooMany.products[1], name: 'Extra 3' },
      ]
      expect(generatedSeedSchema.safeParse(tooMany).success).toBe(false)
    })

    it('requires integer IDR basePrice > 0 and originalPrice > basePrice when present', () => {
      const zeroPrice = createValidSeed()
      zeroPrice.products[0].basePrice = 0
      expect(generatedSeedSchema.safeParse(zeroPrice).success).toBe(false)

      const floatPrice = createValidSeed()
      floatPrice.products[0].basePrice = 15000.5
      expect(generatedSeedSchema.safeParse(floatPrice).success).toBe(false)

      const badOriginal = createValidSeed()
      badOriginal.products[0].originalPrice = 22000
      expect(generatedSeedSchema.safeParse(badOriginal).success).toBe(false)
    })

    it('requires at least one 0-modifier base option when a variant has options', () => {
      const missingBase = createValidSeed()
      missingBase.products[0].variants = [
        {
          name: 'Ukuran',
          required: true,
          options: [
            { label: 'Medium', priceModifier: 3000 },
            { label: 'Large', priceModifier: 6000 },
          ],
        },
      ]
      expect(generatedSeedSchema.safeParse(missingBase).success).toBe(false)
    })

    it('requires positive duration minutes when validating appointment_booking intent', () => {
      const seedWithoutDuration = createValidSeed()
      expect(
        validateGeneratedSeedForIntent(seedWithoutDuration, 'appointment_booking').success,
      ).toBe(false)

      const seedWithDuration = createValidSeed()
      seedWithDuration.products = seedWithDuration.products.map(product => ({
        ...product,
        duration: 45,
      }))
      expect(validateGeneratedSeedForIntent(seedWithDuration, 'appointment_booking').success).toBe(
        true,
      )
    })
  })

  describe('buildOpenAiSeedPrompt', () => {
    it('builds Indonesian prompt with business context, integer IDR pricing, and Transaction Intent guidance', () => {
      const prompt = buildOpenAiSeedPrompt({
        address: 'Jl. Riau No. 12',
        businessName: 'Kopi Senja Utama',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        city: 'Bandung',
        contentLanguage: 'id',
        primaryType: 'coffee_shop',
        transactionIntent: 'direct_order',
      })

      expect(prompt).toContain('Kopi Senja Utama')
      expect(prompt).toContain('Bandung')
      expect(prompt).toContain('Jl. Riau No. 12')
      expect(prompt).toContain('Coffee Shop & Roastery')
      expect(prompt).toContain('coffee_shop')
      expect(prompt).toContain('Bahasa Indonesia')
      expect(prompt).toContain('IDR')
      expect(prompt).toContain('direct_order')
    })

    it('builds English prompt with appointment_booking duration guidance when contentLanguage is en', () => {
      const prompt = buildOpenAiSeedPrompt({
        businessName: 'Serenity Hair Studio',
        businessType: 'beauty_wellness',
        category: 'Hair Salon & Barbershop',
        city: 'Jakarta Selatan',
        contentLanguage: 'en',
        transactionIntent: 'appointment_booking',
      })

      expect(prompt).toContain('Serenity Hair Studio')
      expect(prompt).toContain('English')
      expect(prompt).toContain('appointment_booking')
      expect(prompt).toContain('duration')
      expect(prompt).toContain('IDR')
    })

    it('includes intent-specific guidance for inquiry_quote and reservation', () => {
      const inquiryPrompt = buildOpenAiSeedPrompt({
        businessName: 'Ruang Rupa Interior',
        businessType: 'services',
        category: 'Custom Interior & Renovation',
        contentLanguage: 'id',
        transactionIntent: 'inquiry_quote',
      })
      expect(inquiryPrompt).toContain('inquiry_quote')

      const reservationPrompt = buildOpenAiSeedPrompt({
        businessName: 'Villa Ombak',
        businessType: 'hospitality',
        category: 'Boutique Hotel & Villa',
        contentLanguage: 'en',
        transactionIntent: 'reservation',
      })
      expect(reservationPrompt).toContain('reservation')
    })
  })

  describe('strict OpenAI JSON Schema', () => {
    it('satisfies OpenAI strict structured output constraints on all objects and nullable fields', () => {
      expect(OPENAI_RESPONSES_API_URL).toBe('https://api.openai.com/v1/responses')

      function collectObjectSchemas(node: Record<string, unknown>): Array<Record<string, unknown>> {
        if (node.type === 'object') {
          const properties = node.properties as Record<string, Record<string, unknown>>
          return [node, ...Object.values(properties).flatMap(collectObjectSchemas)]
        }
        if (node.type === 'array' && node.items) {
          return collectObjectSchemas(node.items as Record<string, unknown>)
        }
        if (Array.isArray(node.anyOf)) {
          return (node.anyOf as Array<Record<string, unknown>>).flatMap(collectObjectSchemas)
        }
        return []
      }

      const objectSchemas = collectObjectSchemas(STOREFRONT_SEED_JSON_SCHEMA)
      expect(objectSchemas.length).toBeGreaterThan(0)

      for (const objectSchema of objectSchemas) {
        expect(objectSchema.additionalProperties).toBe(false)
        const properties = objectSchema.properties as Record<string, Record<string, unknown>>
        const required = [...(objectSchema.required as string[])].sort()
        expect(required).toEqual(Object.keys(properties).sort())
      }
      const productProps = (
        (STOREFRONT_SEED_JSON_SCHEMA.properties as Record<string, Record<string, unknown>>).products
          .items as Record<string, Record<string, unknown>>
      ).properties as Record<string, Record<string, unknown>>
      expect(productProps.originalPrice.anyOf).toEqual([
        expect.objectContaining({ type: 'integer', exclusiveMinimum: 0 }),
        { type: 'null' },
      ])
      expect(productProps.duration.anyOf).toEqual([
        expect.objectContaining({ type: 'integer', exclusiveMinimum: 0 }),
        { type: 'null' },
      ])
    })
  })
  describe('generator index public barrel', () => {
    it('exports generatedSeedSchema from client index without leaking server-only OpenAI or slug modules', () => {
      expect('generatedSeedSchema' in clientIndex).toBe(true)
      expect('generateTenantSlug' in clientIndex).toBe(false)
      expect('generateCategorySlug' in clientIndex).toBe(false)
      expect('buildOpenAiSeedPrompt' in clientIndex).toBe(false)
      expect('generateStorefrontSeed' in clientIndex).toBe(false)
      expect('OPENAI_RESPONSES_API_URL' in clientIndex).toBe(false)
      expect('STOREFRONT_SEED_JSON_SCHEMA' in clientIndex).toBe(false)
    })
    it('exports resolveMapsLinkInputSchema and slugAvailabilityQuerySchema without leaking places or maps-url runtime code', () => {
      expect('resolveMapsLinkInputSchema' in clientIndex).toBe(true)
      expect('slugAvailabilityQuerySchema' in clientIndex).toBe(true)
      expect('lookupGoogleMapsBusiness' in clientIndex).toBe(false)
      expect('parseGoogleMapsInput' in clientIndex).toBe(false)
      expect('mapGooglePlaceToProfile' in clientIndex).toBe(false)
      expect('classifyGooglePlaceTypes' in clientIndex).toBe(false)
      expect(typeof parseGoogleMapsInput).toBe('function')
      expect(typeof classifyGooglePlaceTypes).toBe('function')
      expect(typeof mapGooglePlaceToProfile).toBe('function')
      expect(typeof lookupGoogleMapsBusiness).toBe('function')
      expect(typeof ENTERPRISE_PLACE_FIELD_MASK).toBe('string')
    })
  })
  describe('resolveMapsLinkInputSchema', () => {
    it('coalesces input, url, and placeId and trims whitespace', () => {
      expect(
        resolveMapsLinkInputSchema.parse({
          input: '  https://maps.app.goo.gl/abc  ',
          locale: 'en',
        }),
      ).toEqual({
        input: 'https://maps.app.goo.gl/abc',
        locale: 'en',
      })
      expect(resolveMapsLinkInputSchema.parse({ url: ' https://g.page/kopi ' })).toEqual({
        input: 'https://g.page/kopi',
        locale: undefined,
      })
      expect(resolveMapsLinkInputSchema.parse({ placeId: ' ChIJabc123456 ' })).toEqual({
        input: 'ChIJabc123456',
        locale: undefined,
      })
    })

    it('rejects missing or whitespace-only inputs with a field error on input', () => {
      const emptyResult = resolveMapsLinkInputSchema.safeParse({ input: '   ' })
      expect(emptyResult.success).toBe(false)
      expect(
        emptyResult.error ? z.flattenError(emptyResult.error).fieldErrors.input?.length : 0,
      ).toBeGreaterThan(0)

      const missingResult = resolveMapsLinkInputSchema.safeParse({})
      expect(missingResult.success).toBe(false)
    })
  })
  describe('slugAvailabilityQuerySchema', () => {
    it('trims, lowercases, and validates tenant slug syntax and length', () => {
      expect(slugAvailabilityQuerySchema.parse({ slug: '  Kopi-Senja-1  ' })).toEqual({
        slug: 'kopi-senja-1',
      })
      expect(slugAvailabilityQuerySchema.safeParse({ slug: '' }).success).toBe(false)
      expect(slugAvailabilityQuerySchema.safeParse({ slug: 'INVALID SLUG' }).success).toBe(false)
      expect(slugAvailabilityQuerySchema.safeParse({ slug: 'a'.repeat(51) }).success).toBe(false)
    })
  })

  describe('generatedWebsiteSchema', () => {
    it('validates canonical OperatingHours and SpecificationItem while rejecting legacy OperatingHours keys', () => {
      const valid = generatedWebsiteSchema.safeParse({
        categories: [{ name: 'Coffee' }],
        business: {
          name: 'Kopi Senja',
          operatingHours: {
            isOpen: true,
            schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: '08:00' }],
          },
        },
        products: [
          {
            name: 'Espresso',
            basePrice: 20000,
            specifications: [{ label: 'Origin', value: 'Gayo' }],
          },
        ],
      })
      expect(valid.success).toBe(true)

      const legacy = generatedWebsiteSchema.safeParse({
        categories: [{ name: 'Coffee' }],
        products: [{ name: 'Espresso', basePrice: 20000 }],
        business: {
          name: 'Kopi Senja',
          operatingHours: { closeTime: '22:00', openTime: '08:00' },
        },
      })
      expect(legacy.success).toBe(false)
    })
  })
})
