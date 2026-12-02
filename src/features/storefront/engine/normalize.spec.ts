import { describe, expect, it } from 'vitest'

import { getRegionBlocks, normalizeStorefrontBlocks } from './normalize'
import { StorefrontBlockSchema, StorefrontConfigSchema } from './schema'

describe('StorefrontConfigSchema and StorefrontBlockSchema', () => {
  it('accepts all 11 version-1 StorefrontBlockType values across header, sections, and footer', () => {
    const validBlocks = [
      {
        id: 'blk-ann',
        type: 'announcement_bar',
        content: { linkHref: '#catalog', linkLabel: 'Lihat', text: 'Promo akhir pekan' },
        isVisible: true,
        region: 'header',
        sortOrder: 1,
      },
      {
        id: 'blk-nav',
        type: 'header_nav',
        isVisible: true,
        region: 'header',
        sortOrder: 2,
        content: {
          logoUrl: 'https://cdn.example.com/logo.png',
          navigation: [{ href: '#catalog', label: 'Menu' }],
          showSearch: true,
          showTray: true,
        },
      },
      {
        id: 'blk-hero',
        type: 'hero',
        isVisible: true,
        region: 'sections',
        sortOrder: 1,
        content: {
          primaryButtonText: 'Pesan',
          secondaryButtonText: 'Cerita Kami',
          subtitle: 'Seduhan Nusantara',
          title: 'Kopi Senja',
        },
      },
      {
        id: 'blk-cats',
        type: 'featured_categories',
        content: { categoryIds: ['cat-1'], maxItems: 4 },
        isVisible: true,
        region: 'sections',
        sortOrder: 2,
      },
      {
        id: 'blk-grid',
        type: 'catalog_grid',
        content: { categoryId: null, cols: 3, showCategoryBar: true, showSearch: true },
        isVisible: true,
        region: 'sections',
        sortOrder: 3,
      },
      {
        id: 'blk-story',
        type: 'story',
        content: { body: 'Dipanggang setiap hari.', eyebrow: 'Tentang Kami', title: 'Asal Biji' },
        isVisible: true,
        region: 'sections',
        sortOrder: 4,
      },
      {
        id: 'blk-gallery',
        type: 'gallery',
        content: { images: [{ caption: 'Barista', imageUrl: 'https://cdn.example.com/1.jpg' }] },
        isVisible: true,
        region: 'sections',
        sortOrder: 5,
      },
      {
        id: 'blk-hours',
        type: 'operating_hours',
        content: { schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: '08:00' }] },
        isVisible: true,
        region: 'sections',
        sortOrder: 6,
      },
      {
        id: 'blk-reviews',
        type: 'reviews',
        isVisible: true,
        region: 'sections',
        sortOrder: 7,
        content: {
          googleMapsUrl: 'https://maps.google.com/?cid=123',
          testimonials: [{ authorName: 'Rina', quote: 'Kopinya enak!', roleOrSource: 'Pelanggan' }],
        },
      },
      {
        id: 'blk-footer',
        type: 'storefront_footer',
        isVisible: true,
        region: 'footer',
        sortOrder: 1,
        content: {
          navigation: [{ href: '#hours', label: 'Lokasi' }],
          socialLinks: { instagram: 'https://instagram.com/kopisenja' },
          tagline: 'Seduhan hangat',
        },
      },
      {
        id: 'blk-wa',
        type: 'whatsapp_button',
        content: { label: 'Chat Kami', prefillMessage: 'Halo' },
        isVisible: true,
        region: 'footer',
        sortOrder: 2,
      },
    ]

    const result = StorefrontConfigSchema.safeParse({
      sections: validBlocks,
      theme: { layoutId: 'roast-craft', themeColor: '#C6936B' },
    })

    expect(result.success).toBe(true)
    expect(result.data?.sections).toHaveLength(11)
  })

  it('strictly rejects newsletter_signup, legacy unmapped types, and unknown block types', () => {
    const newsletterResult = StorefrontConfigSchema.safeParse({
      sections: [
        {
          id: 'blk-newsletter',
          type: 'newsletter_signup',
          content: {},
          isVisible: true,
          region: 'footer',
          sortOrder: 1,
        },
      ],
    })
    expect(newsletterResult.success).toBe(false)

    const unknownResult = StorefrontBlockSchema.safeParse({
      id: 'blk-unknown',
      type: 'custom_widget',
      content: {},
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    })

    expect(unknownResult.success).toBe(false)

    const legacyCatalogResult = StorefrontBlockSchema.safeParse({
      id: 'sec-catalog',
      type: 'catalog',
      content: {},
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    })
    expect(legacyCatalogResult.success).toBe(false)
  })
})

describe('normalizeStorefrontBlocks (legacy 6-section migration)', () => {
  it('maps legacy 6-section rows into 3 regions, preserves ids/content/isVisible, and synthesizes header_nav only', () => {
    const legacySections = [
      {
        id: 'sec-hero',
        type: 'hero',
        sortOrder: 1,
        content: {
          subtitle: 'Seduhan hangat',
          title: 'Warung Kopi Nusantara',
        },
      },
      {
        id: 'sec-catalog',
        type: 'catalog',
        isVisible: true,
        sortOrder: 2,
        content: {
          searchPlaceholder: 'Cari menu...',
        },
      },
      {
        id: 'sec-reviews',
        type: 'reviews',
        isVisible: false,
        sortOrder: 3,
        content: {
          googleMapsUrl: 'https://maps.google.com/?cid=456',
          items: [{ authorName: 'Siti', quote: 'Segar' }],
          testimonials: [{ authorName: 'Budi', quote: 'Mantap' }],
        },
      },
      {
        id: 'sec-gallery',
        type: 'gallery',
        isVisible: true,
        sortOrder: 4,
        content: {
          images: [{ caption: 'Suasana', imageUrl: 'https://cdn.example.com/foto.jpg' }],
        },
      },
      {
        id: 'sec-hours',
        type: 'operating_hours',
        isVisible: true,
        sortOrder: 5,
        content: {
          schedules: [{ close: '21:00', day: 'monday', isClosed: false, open: '08:00' }],
        },
      },
      {
        id: 'sec-footer',
        type: 'footer',
        isVisible: true,
        sortOrder: 6,
        content: {
          navigation: [{ href: '#catalog', label: 'Menu' }],
          socialLinks: { instagram: 'https://instagram.com/warungkopi' },
          tagline: 'Sejak 2018',
        },
      },
    ]

    const normalized = normalizeStorefrontBlocks(legacySections)

    expect(normalized.map(b => b.type)).toEqual([
      'header_nav',
      'hero',
      'catalog_grid',
      'reviews',
      'gallery',
      'operating_hours',
      'storefront_footer',
    ])

    expect(normalized.some(b => b.type === 'announcement_bar')).toBe(false)
    expect(normalized.some(b => b.type === 'featured_categories')).toBe(false)
    expect(normalized.some(b => b.type === 'story')).toBe(false)
    expect(normalized.some(b => b.type === 'whatsapp_button')).toBe(false)

    const headerBlocks = getRegionBlocks(normalized, 'header')
    expect(headerBlocks).toEqual([
      {
        id: 'blk-header-nav',
        type: 'header_nav',
        content: { showSearch: true, showTray: true },
        isVisible: true,
        region: 'header',
        sortOrder: 1,
      },
    ])

    const sectionBlocks = getRegionBlocks(normalized, 'sections')
    expect(
      sectionBlocks.map(b => ({ id: b.id, isVisible: b.isVisible, sortOrder: b.sortOrder })),
    ).toEqual([
      { id: 'sec-hero', isVisible: true, sortOrder: 1 },
      { id: 'sec-catalog', isVisible: true, sortOrder: 2 },
      { id: 'sec-reviews', isVisible: false, sortOrder: 3 },
      { id: 'sec-gallery', isVisible: true, sortOrder: 4 },
      { id: 'sec-hours', isVisible: true, sortOrder: 5 },
    ])

    const catalogBlock = sectionBlocks.find(b => b.id === 'sec-catalog')
    expect(catalogBlock?.content).toEqual({ searchPlaceholder: 'Cari menu...' })
    expect(catalogBlock?.content).not.toHaveProperty('title')

    const reviewsBlock = sectionBlocks.find(b => b.id === 'sec-reviews')
    expect(reviewsBlock?.content).toEqual({
      googleMapsUrl: 'https://maps.google.com/?cid=456',
      items: [{ authorName: 'Siti', quote: 'Segar' }],
      testimonials: [{ authorName: 'Budi', quote: 'Mantap' }],
    })

    const footerBlocks = getRegionBlocks(normalized, 'footer')
    expect(footerBlocks).toEqual([
      {
        id: 'sec-footer',
        type: 'storefront_footer',
        isVisible: true,
        region: 'footer',
        sortOrder: 1,
        content: {
          navigation: [{ href: '#catalog', label: 'Menu' }],
          socialLinks: { instagram: 'https://instagram.com/warungkopi' },
          tagline: 'Sejak 2018',
        },
      },
    ])
  })

  it('preserves intentional header_nav deletion on modern 3-region configs without re-injecting it', () => {
    const modernWithoutHeaderNav = [
      {
        id: 'blk-ann-1',
        type: 'announcement_bar',
        content: { text: 'Gratis ongkir' },
        isVisible: true,
        region: 'header',
        sortOrder: 4,
      },
      {
        id: 'blk-hero-1',
        type: 'hero',
        content: { title: 'Modern Store' },
        isVisible: true,
        region: 'sections',
        sortOrder: 10,
      },
      {
        id: 'blk-footer-1',
        type: 'storefront_footer',
        content: { tagline: 'Bandung' },
        isVisible: true,
        region: 'footer',
        sortOrder: 9,
      },
    ]

    const normalized = normalizeStorefrontBlocks(modernWithoutHeaderNav)
    expect(normalized.some(b => b.type === 'header_nav')).toBe(false)
    expect(getRegionBlocks(normalized, 'header')).toEqual([
      {
        id: 'blk-ann-1',
        type: 'announcement_bar',
        content: { text: 'Gratis ongkir' },
        isVisible: true,
        region: 'header',
        sortOrder: 1,
      },
    ])

    const modernEmptyHeader = [
      {
        id: 'blk-hero-only',
        type: 'hero',
        content: { title: 'No Header At All' },
        isVisible: true,
        region: 'sections',
        sortOrder: 3,
      },
    ]
    const normalizedNoHeader = normalizeStorefrontBlocks(modernEmptyHeader)
    expect(getRegionBlocks(normalizedNoHeader, 'header')).toEqual([])
    expect(normalizedNoHeader).toEqual([
      {
        id: 'blk-hero-only',
        type: 'hero',
        content: { title: 'No Header At All' },
        isVisible: true,
        region: 'sections',
        sortOrder: 1,
      },
    ])
  })

  it('supports repeatable catalog_grid blocks and re-indexes sortOrder sequentially from 1 per region', () => {
    const repeatableInput = [
      {
        id: 'grid-coffee',
        type: 'catalog_grid',
        content: { categoryId: 'cat-coffee', title: 'Kopi' },
        isVisible: true,
        region: 'sections',
        sortOrder: 20,
      },
      {
        id: 'hero-main',
        type: 'hero',
        content: { title: 'Roast Craft' },
        isVisible: true,
        region: 'sections',
        sortOrder: 5,
      },
      {
        id: 'grid-pastry',
        type: 'catalog_grid',
        content: { categoryId: 'cat-pastry', title: 'Pastry' },
        isVisible: false,
        region: 'sections',
        sortOrder: 35,
      },
      {
        id: 'wa-fab',
        type: 'whatsapp_button',
        content: { label: 'Chat' },
        isVisible: true,
        region: 'footer',
        sortOrder: 8,
      },
      {
        id: 'footer-main',
        type: 'storefront_footer',
        content: { tagline: 'Freshly brewed' },
        isVisible: true,
        region: 'footer',
        sortOrder: 2,
      },
    ]

    const normalized = normalizeStorefrontBlocks(repeatableInput)
    expect(getRegionBlocks(normalized, 'sections').map(b => [b.id, b.type, b.sortOrder])).toEqual([
      ['hero-main', 'hero', 1],
      ['grid-coffee', 'catalog_grid', 2],
      ['grid-pastry', 'catalog_grid', 3],
    ])
    expect(getRegionBlocks(normalized, 'footer').map(b => [b.id, b.type, b.sortOrder])).toEqual([
      ['footer-main', 'storefront_footer', 1],
      ['wa-fab', 'whatsapp_button', 2],
    ])
  })

  it('does not duplicate header_nav when already present on a legacy-shaped row and rejects newsletter_signup', () => {
    const withExistingNav = [
      {
        id: 'custom-nav',
        type: 'header_nav',
        content: { showSearch: false, showTray: true },
        isVisible: true,
        sortOrder: 1,
      },
      {
        id: 'sec-catalog',
        type: 'catalog',
        content: {},
        isVisible: true,
        sortOrder: 2,
      },
    ]

    const normalized = normalizeStorefrontBlocks(withExistingNav)
    const headerBlocks = getRegionBlocks(normalized, 'header')
    expect(headerBlocks).toHaveLength(1)
    expect(headerBlocks[0]?.id).toBe('custom-nav')
    expect(headerBlocks[0]?.content).toEqual({ showSearch: false, showTray: true })

    expect(normalizeStorefrontBlocks([])).toEqual([])
    expect(() =>
      normalizeStorefrontBlocks([
        {
          id: 'blk-newsletter',
          type: 'newsletter_signup',
          content: {},
          isVisible: true,
          region: 'footer',
          sortOrder: 1,
        },
      ]),
    ).toThrow()
  })
})
