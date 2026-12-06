import type { StorefrontRegion } from '../types'

import { describe, expect, it } from 'vitest'

import { ACTIVE_THEMES, getThemeManifest, ROAST_CRAFT_THEME_ID } from './manifest'
import { ROAST_CRAFT_MANIFEST } from './roast-craft'
import { UPCOMING_THEMES } from './upcoming'

describe('storefront theme registry and Roast Craft manifest', () => {
  it('registers Roast Craft Variant B as the active flagship theme', () => {
    expect(ROAST_CRAFT_THEME_ID).toBe('roast-craft')
    expect(ROAST_CRAFT_MANIFEST.id).toBe('roast-craft')
    expect(ROAST_CRAFT_MANIFEST.name).toBe('Roast Craft')
    expect(ROAST_CRAFT_MANIFEST.subtitle).toBe('Caramel & Espresso Origin')
    expect(ROAST_CRAFT_MANIFEST.status).toBe('active')
    expect(ROAST_CRAFT_MANIFEST.defaultTokens).toEqual({
      accent: '#C6936B',
      accentDark: '#A7744E',
      accentHover: '#D4A37D',
      accentSubtle: '#FBF8F3',
    })
    expect(ACTIVE_THEMES).toEqual([ROAST_CRAFT_MANIFEST])
  })

  it('defines 3-region allowedBlocks for Roast Craft strictly excluding newsletter_signup', () => {
    expect(ROAST_CRAFT_MANIFEST.allowedBlocks).toEqual({
      footer: ['storefront_footer', 'whatsapp_button'],
      header: ['announcement_bar', 'header_nav'],
      sections: [
        'hero',
        'featured_categories',
        'catalog_grid',
        'story',
        'gallery',
        'operating_hours',
        'reviews',
      ],
    })

    const allAllowed = Object.values(ROAST_CRAFT_MANIFEST.allowedBlocks).flat()
    expect(allAllowed).toHaveLength(11)
    expect(allAllowed).not.toContain('newsletter_signup')
  })

  it('orders Roast Craft defaultBlocks sequentially 1-based per region without Chrome headings or Google ratings', () => {
    const regions: StorefrontRegion[] = ['header', 'sections', 'footer']
    const seenIds = new Set<string>()

    for (const region of regions) {
      const regionBlocks = ROAST_CRAFT_MANIFEST.defaultBlocks.filter(b => b.region === region)
      expect(regionBlocks.length).toBeGreaterThan(0)

      regionBlocks.forEach((block, index) => {
        expect(seenIds.has(block.id)).toBe(false)
        seenIds.add(block.id)
        expect(block.sortOrder).toBe(index + 1)
        expect(block.isVisible).toBe(true)
        expect(ROAST_CRAFT_MANIFEST.allowedBlocks[region]).toContain(block.type)
      })
    }

    const chromeHeadedBlocks = ROAST_CRAFT_MANIFEST.defaultBlocks.filter(block =>
      ['featured_categories', 'catalog_grid', 'gallery', 'operating_hours', 'reviews'].includes(
        block.type,
      ),
    )
    for (const block of chromeHeadedBlocks) {
      expect(block.content.title).toBeUndefined()
    }

    const serialized = JSON.stringify(ROAST_CRAFT_MANIFEST.defaultBlocks)
    expect(serialized).not.toMatch(/4\.9|google reviews|"rating"/i)
  })

  it('resolves Roast Craft manifest for active, legacy, unknown, or missing theme IDs', () => {
    expect(getThemeManifest('roast-craft')).toBe(ROAST_CRAFT_MANIFEST)
    expect(getThemeManifest('modern')).toBe(ROAST_CRAFT_MANIFEST)
    expect(getThemeManifest('classic')).toBe(ROAST_CRAFT_MANIFEST)
    expect(getThemeManifest('unknown-theme')).toBe(ROAST_CRAFT_MANIFEST)
    expect(getThemeManifest(null)).toBe(ROAST_CRAFT_MANIFEST)
    expect(getThemeManifest(undefined)).toBe(ROAST_CRAFT_MANIFEST)
  })

  it('lists all seven upcoming themes with status "soon"', () => {
    expect(UPCOMING_THEMES).toHaveLength(7)
    expect(UPCOMING_THEMES.map(t => t.name)).toEqual([
      'Botanical Brew',
      'Warm Editorial',
      'Bright Retail',
      'Gallery Grid',
      'Dark Kinetic',
      'Pantry List',
      'Mono Minimal',
    ])
    for (const theme of UPCOMING_THEMES) {
      expect(theme.status).toBe('soon')
      expect(theme.id.length).toBeGreaterThan(0)
      expect(theme.subtitle.length).toBeGreaterThan(0)
    }
  })
})
