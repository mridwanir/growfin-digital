import type * as NextNavigationModule from 'next/navigation'

import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontBlock } from '@/db/schema/storefront'

import { and, eq } from 'drizzle-orm'
import crypto from 'node:crypto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import SitePage from '@/app/(storefront)/site/[slug]/page'
import { db } from '@/db'
import { organization as tenants, user } from '@/db/schema/auth'
import { products, productVariants } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { createProductAction, updateProductAction } from '@/features/catalog/server'
import { publishStorefrontDraftAction, saveStorefrontDraftAction } from '@/features/editor/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    get: (name: string) => (name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined),
  })),
}))

vi.mock('next/navigation', async importOriginal => {
  const actual = await importOriginal<typeof NextNavigationModule>()
  return {
    ...actual,
    notFound: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND')
    }),
    redirect: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`)
    }),
  }
})

type Tier = 'instan' | 'pro_advanced' | 'pro_basic' | 'trial'

const GALLERY = ['https://img.test/a.jpg', 'https://img.test/b.jpg']
const PRICED_VARIANT = [
  {
    name: 'Ukuran',
    options: [
      { label: 'Kecil', priceModifier: 0 },
      { label: 'Besar', priceModifier: 5000 },
    ],
  },
]

describe('plan gating on catalog writes, editor publish, and storefront render (G1 to G9)', () => {
  const merchantId = crypto.randomUUID()
  const fixtures: TestTenantFixture[] = []

  beforeAll(async () => {
    await db.insert(user).values({
      id: merchantId,
      name: 'Gating Merchant',
      email: `gating-${Date.now()}@growfin.test`,
      emailVerified: true,
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
    await db.delete(user).where(eq(user.id, merchantId))
  })

  async function tenantOn(tier: Tier, status: 'draft' | 'published' = 'published') {
    const fixture = await createTestTenant({
      packageTier: tier,
      status: tier === 'trial' ? 'draft' : status,
      userId: merchantId,
    })
    fixtures.push(fixture)
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantId }),
    )
    return fixture
  }

  function fieldErrors(result: unknown): Record<string, string[]> {
    return (
      (result as { validationErrors?: { fieldErrors?: Record<string, string[]> } })
        ?.validationErrors?.fieldErrors ?? {}
    )
  }

  it('g4: Instan cannot create a product with compare-at price, gallery, specifications, or priced variants', async () => {
    const fixture = await tenantOn('instan')
    const result = await createProductAction({
      name: 'Terbatas',
      basePrice: 10_000,
      imageGallery: GALLERY,
      originalPrice: 20_000,
      specifications: [{ label: 'Berat', value: '1 kg' }],
      variants: PRICED_VARIANT,
    })
    const errors = fieldErrors(result)
    expect(Object.keys(errors).sort()).toEqual([
      'imageGallery',
      'originalPrice',
      'specifications',
      'variants',
    ])
    expect(errors.originalPrice?.[0]).toContain('Pro Basic')
    expect(errors.imageGallery?.[0]).toContain('Pro Advanced')
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(rows).toHaveLength(0)
  })

  it('g4: Pro Basic can use compare-at price but not marketplace catalog fields', async () => {
    const fixture = await tenantOn('pro_basic')
    const allowed = await createProductAction({
      name: 'Diskon',
      basePrice: 10_000,
      originalPrice: 20_000,
    })
    expect(allowed).toHaveProperty('data.originalPrice', 20_000)
    const rejected = await createProductAction({
      name: 'Galeri',
      basePrice: 10_000,
      imageGallery: GALLERY,
    })
    expect(Object.keys(fieldErrors(rejected))).toEqual(['imageGallery'])
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(rows).toHaveLength(1)
  })

  it('g3: Trial can write every showcase field', async () => {
    await tenantOn('trial')
    const result = await createProductAction({
      name: 'Pameran',
      basePrice: 10_000,
      imageGallery: GALLERY,
      originalPrice: 20_000,
      specifications: [{ label: 'Berat', value: '1 kg' }],
      variants: PRICED_VARIANT,
    })
    expect(result).toHaveProperty('data.originalPrice', 20_000)
    expect(result).toHaveProperty('data.imageGallery', GALLERY)
  })

  it('g5: after a downgrade, dormant values stay editable and can be cleared but not changed', async () => {
    const fixture = await tenantOn('pro_advanced')
    const created = await createProductAction({
      name: 'Dorman',
      basePrice: 10_000,
      imageGallery: GALLERY,
      originalPrice: 20_000,
      specifications: [{ label: 'Berat', value: '1 kg' }],
      variants: PRICED_VARIANT,
    })
    const productId = (created as { data: { id: string } }).data.id

    await db.update(tenants).set({ packageTier: 'instan' }).where(eq(tenants.id, fixture.tenantId))

    // The form resends unchanged restricted values while the owner edits the name.
    const renamed = await updateProductAction({
      name: 'Dorman Baru',
      imageGallery: GALLERY,
      originalPrice: 20_000,
      productId,
      specifications: [{ label: 'Berat', value: '1 kg' }],
      variants: PRICED_VARIANT,
    })
    expect(renamed).toHaveProperty('data.name', 'Dorman Baru')
    expect(renamed).toHaveProperty('data.imageGallery', GALLERY)

    const changed = await updateProductAction({
      imageGallery: [...GALLERY, 'https://img.test/c.jpg'],
      originalPrice: 25_000,
      productId,
    })
    expect(Object.keys(fieldErrors(changed)).sort()).toEqual(['imageGallery', 'originalPrice'])

    const cleared = await updateProductAction({
      imageGallery: [],
      originalPrice: null,
      productId,
    })
    expect(cleared).toHaveProperty('data.originalPrice', null)
    expect(cleared).toHaveProperty('data.imageGallery', [])
    const variants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, productId))
    expect(variants).toHaveLength(1)
  })

  it('g7: saving a draft keeps button labels, and publishing removes them on Instan', async () => {
    const fixture = await tenantOn('instan')
    const blocks = [
      {
        id: 'sec-hero',
        type: 'hero',
        content: { primaryButtonText: 'Pesan Sekarang', title: 'Judul' },
        isVisible: true,
        region: 'sections',
        sortOrder: 1,
      },
    ] as unknown as StorefrontBlock[]
    const saved = await saveStorefrontDraftAction({ blocks })
    expect(JSON.stringify(saved)).toContain('Pesan Sekarang')

    const published = await publishStorefrontDraftAction()
    expect(JSON.stringify(published)).not.toContain('Pesan Sekarang')

    const [draft] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
    expect(JSON.stringify(draft?.blocks)).toContain('Pesan Sekarang')
  })

  it('g8: the storefront hides restricted data that is already stored when the plan lacks it', async () => {
    const fixture = await tenantOn('pro_advanced')
    await createProductAction({
      name: 'Kopi Diskon Unik',
      basePrice: 10_000,
      imageGallery: GALLERY,
      originalPrice: 99_000,
      variants: PRICED_VARIANT,
    })
    const render = async () =>
      renderToStaticMarkup(await SitePage({ params: Promise.resolve({ slug: fixture.slug }) }))

    const full = await render()
    expect(full).toContain('Rp 99.000')
    expect(full).not.toContain('href="https://meracik.web.id"')

    await db.update(tenants).set({ packageTier: 'instan' }).where(eq(tenants.id, fixture.tenantId))
    const limited = await render()
    expect(limited).toContain('Kopi Diskon Unik')
    expect(limited).not.toContain('Rp 99.000')
    expect(limited).toContain('href="https://meracik.web.id"')

    // The data is not deleted: upgrading shows it again.
    await db
      .update(tenants)
      .set({ packageTier: 'pro_advanced' })
      .where(eq(tenants.id, fixture.tenantId))
    expect(await render()).toContain('Rp 99.000')
  })
})
