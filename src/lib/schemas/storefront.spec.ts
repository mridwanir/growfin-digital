import type {
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontConfigStatus,
  StorefrontRegion,
  StorefrontTheme,
} from './storefront'

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import {
  buildStorefrontBlockSchema,
  buildStorefrontConfigSchema,
  buildStorefrontThemeSchema,
  HeroBlockContentSchema,
  STOREFRONT_BLOCK_TYPES,
  STOREFRONT_REGIONS,
  StorefrontBlockSchema,
  StorefrontBlockTypeSchema,
  StorefrontConfigSchema,
  StorefrontConfigStatusSchema,
  StorefrontRegionSchema,
  StorefrontThemeSchema,
} from './storefront'

describe('pure Zod v4 Storefront leaf schemas', () => {
  it('stays a pure zero-DB, zero-server-only, zero-feature leaf module', () => {
    const source = readFileSync(path.resolve(import.meta.dirname, 'storefront.ts'), 'utf8')
    expect(source).not.toMatch(/drizzle-orm/)
    expect(source).not.toMatch(/server-only/)
    expect(source).not.toMatch(/['"]next\//)
    expect(source).not.toMatch(/@\/features\//)
  })

  it('infers canonical StorefrontRegion, StorefrontBlockType, StorefrontConfigStatus, StorefrontBlock, and StorefrontTheme types', () => {
    expectTypeOf<StorefrontRegion>().toEqualTypeOf<'header' | 'sections' | 'footer'>()
    expectTypeOf<StorefrontConfigStatus>().toEqualTypeOf<'draft' | 'published'>()
    expectTypeOf<StorefrontBlockType>().toEqualTypeOf<(typeof STOREFRONT_BLOCK_TYPES)[number]>()
    expect(STOREFRONT_REGIONS).toEqual(['header', 'sections', 'footer'])
    expect(StorefrontRegionSchema.parse('sections')).toBe('sections')
    expect(StorefrontBlockTypeSchema.parse('hero')).toBe('hero')
    expect(StorefrontConfigStatusSchema.parse('draft')).toBe('draft')
    expect(STOREFRONT_BLOCK_TYPES).toHaveLength(11)

    const parsedBlock = StorefrontBlockSchema.parse({
      id: 'blk-hero',
      type: 'hero',
      content: { title: 'Kopi Senja', whatsappButtonText: 'Chat WA' },
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    })
    const block: StorefrontBlock = parsedBlock
    expect(block.id).toBe('blk-hero')
  })

  it('validates structured StorefrontTheme colorPalette fields instead of accepting arbitrary non-string values', () => {
    const validTheme: StorefrontTheme = StorefrontThemeSchema.parse({
      fbType: 'DINE_IN',
      fontFamily: 'font-sans',
      fulfillmentModes: ['DINE_IN', 'DELIVERY'],
      heroSecondaryAction: 'whatsapp',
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
    expect(validTheme.themeColor).toBe('#C6936B')

    const invalidPalette = StorefrontThemeSchema.safeParse({
      colorPalette: {
        accent: 123,
      },
    })
    expect(invalidPalette.success).toBe(false)
  })

  it('supports whatsappButtonText and secondaryButtonText in HeroBlockContentSchema', () => {
    const hero = HeroBlockContentSchema.parse({
      primaryButtonText: 'Order',
      secondaryButtonText: 'Gallery',
      title: 'Roast Craft',
      whatsappButtonText: 'Chat WhatsApp',
    })
    expect(hero.whatsappButtonText).toBe('Chat WhatsApp')
    expect(hero.secondaryButtonText).toBe('Gallery')
  })

  it('builds localized block, theme, and config schemas using blocks as the canonical array key', () => {
    const tId = createTestLocaleTranslator('id', 'common')
    const configSchema = buildStorefrontConfigSchema(tId)
    const blockSchema = buildStorefrontBlockSchema(tId)
    const themeSchema = buildStorefrontThemeSchema(tId)

    expect(
      blockSchema.safeParse({
        id: '',
        type: 'hero',
        isVisible: true,
        region: 'sections',
        sortOrder: 1,
      }).success,
    ).toBe(false)

    expect(themeSchema.safeParse({ fbType: 'UNKNOWN' }).success).toBe(false)

    const validConfig = configSchema.parse({
      theme: { layoutId: 'roast-craft' },
      blocks: [
        {
          id: 'blk-hero',
          type: 'hero',
          content: { title: 'Halo' },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ],
    })
    expect(validConfig.blocks).toHaveLength(1)
    expect(validConfig.blocks[0]?.type).toBe('hero')
    expect(
      StorefrontConfigSchema.safeParse({
        blocks: validConfig.blocks,
        theme: validConfig.theme,
      }).success,
    ).toBe(true)
  })
})
