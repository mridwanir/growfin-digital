import type { StorefrontBlock } from '@/db/schema/storefront'

import { describe, expect, it } from 'vitest'

import {
  findRestrictedProductWrites,
  sanitizeBlocksForPlan,
  sanitizeProductForPlan,
} from './gating'
import { PLAN_DEFINITIONS } from './plans'

const instan = PLAN_DEFINITIONS.instan.capabilities.features
const proBasic = PLAN_DEFINITIONS.pro_basic.capabilities.features
const proAdvanced = PLAN_DEFINITIONS.pro_advanced.capabilities.features
const trial = PLAN_DEFINITIONS.trial.capabilities.features

const showcaseProduct = {
  imageGallery: ['https://img.test/1.jpg', 'https://img.test/2.jpg'],
  originalPrice: 90_000,
  specifications: [{ label: 'Berat', value: '250 g' }],
  variants: [
    {
      name: 'Ukuran',
      options: [
        { label: 'Kecil', priceModifier: 0 },
        { label: 'Besar', priceModifier: 5000 },
      ],
    },
    {
      name: 'Gula',
      options: [
        { label: 'Normal', priceModifier: 0 },
        { label: 'Less', priceModifier: 0 },
      ],
    },
  ],
}

describe('sanitizeProductForPlan (G1, G2, G3)', () => {
  it('g1: Instan hides compare-at price, gallery, specifications, and priced variant groups', () => {
    const result = sanitizeProductForPlan(showcaseProduct, instan)
    expect(result.originalPrice).toBeNull()
    expect(result.imageGallery).toEqual([])
    expect(result.specifications).toEqual([])
    expect(result.variants?.map(variant => variant.name)).toEqual(['Gula'])
  })

  it('g2: Pro Basic keeps compare-at price but still hides marketplace catalog data', () => {
    const result = sanitizeProductForPlan(showcaseProduct, proBasic)
    expect(result.originalPrice).toBe(90_000)
    expect(result.imageGallery).toEqual([])
    expect(result.specifications).toEqual([])
    expect(result.variants).toHaveLength(1)
  })

  it('g3: Trial and Pro Advanced show everything unchanged', () => {
    expect(sanitizeProductForPlan(showcaseProduct, trial)).toBe(showcaseProduct)
    expect(sanitizeProductForPlan(showcaseProduct, proAdvanced)).toBe(showcaseProduct)
  })

  it('does not mutate the input', () => {
    const snapshot = structuredClone(showcaseProduct)
    sanitizeProductForPlan(showcaseProduct, instan)
    expect(showcaseProduct).toEqual(snapshot)
  })
})

describe('findRestrictedProductWrites (G4, G5)', () => {
  it('g4: rejects new restricted values on Instan', () => {
    expect(
      findRestrictedProductWrites(
        {
          imageGallery: ['https://img.test/new.jpg'],
          originalPrice: 50_000,
          specifications: [{ label: 'A', value: 'B' }],
          variants: [{ name: 'Ukuran', options: [{ label: 'Besar', priceModifier: 5000 }] }],
        },
        null,
        instan,
      ),
    ).toEqual(['originalPrice', 'imageGallery', 'specifications', 'variantPriceModifier'])
  })

  it('g4: allows the same restricted values again when they are unchanged (dormant data)', () => {
    expect(findRestrictedProductWrites(showcaseProduct, showcaseProduct, instan)).toEqual([])
  })

  it('g5: allows clearing restricted values and writing zero-modifier variants', () => {
    expect(
      findRestrictedProductWrites(
        {
          imageGallery: [],
          originalPrice: null,
          specifications: [],
          variants: [{ name: 'Gula', options: [{ label: 'Normal', priceModifier: 0 }] }],
        },
        showcaseProduct,
        instan,
      ),
    ).toEqual([])
  })

  it('rejects a changed modifier value even when the option already existed', () => {
    expect(
      findRestrictedProductWrites(
        { variants: [{ name: 'Ukuran', options: [{ label: 'Besar', priceModifier: 9000 }] }] },
        showcaseProduct,
        instan,
      ),
    ).toEqual(['variantPriceModifier'])
  })

  it('ignores fields that are not being written', () => {
    expect(findRestrictedProductWrites({}, showcaseProduct, instan)).toEqual([])
  })

  it('allows everything on plans that include the feature', () => {
    expect(findRestrictedProductWrites(showcaseProduct, null, trial)).toEqual([])
    expect(findRestrictedProductWrites(showcaseProduct, null, proAdvanced)).toEqual([])
    expect(findRestrictedProductWrites({ originalPrice: 50_000 }, null, proBasic)).toEqual([])
    expect(
      findRestrictedProductWrites({ imageGallery: ['https://img.test/x.jpg'] }, null, proBasic),
    ).toEqual(['imageGallery'])
  })
})

describe('sanitizeBlocksForPlan (G7)', () => {
  const blocks = [
    {
      id: 'h',
      type: 'hero',
      content: { primaryButtonText: 'Pesan', secondaryButtonText: 'Menu', title: 'Judul' },
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    },
    {
      id: 'a',
      type: 'announcement_bar',
      content: { linkHref: '#catalog', linkLabel: 'Lihat', text: 'Promo' },
      isVisible: true,
      region: 'header',
      sortOrder: 1,
    },
    {
      id: 'w',
      type: 'whatsapp_button',
      content: { label: 'Chat kami', prefillMessage: 'Halo' },
      isVisible: true,
      region: 'footer',
      sortOrder: 1,
    },
  ] as unknown as StorefrontBlock[]

  it('drops custom button labels without promo and keeps everything else', () => {
    const result = sanitizeBlocksForPlan(blocks, instan)
    expect(result[0]?.content).toEqual({ title: 'Judul' })
    expect(result[1]?.content).toEqual({ linkHref: '#catalog', text: 'Promo' })
    expect(result[2]?.content).toEqual({ prefillMessage: 'Halo' })
  })

  it('keeps labels with promo and does not mutate the input', () => {
    expect(sanitizeBlocksForPlan(blocks, proBasic)).toBe(blocks)
    sanitizeBlocksForPlan(blocks, instan)
    expect((blocks[0]?.content as { primaryButtonText?: string }).primaryButtonText).toBe('Pesan')
  })
})
