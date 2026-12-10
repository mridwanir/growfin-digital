import type * as NextNavigationModule from 'next/navigation'

import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontBlock } from '@/db/schema/storefront'

import { and, count, eq } from 'drizzle-orm'
import crypto from 'node:crypto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import SitePage from '@/app/(storefront)/site/[slug]/page'
import { db } from '@/db'
import { organization as tenants, user } from '@/db/schema/auth'
import { categories, products, productVariants } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import {
  archiveProductCategoryAction,
  archiveProductsAction,
  bulkUpdateProductsAction,
  createProductAction,
  createProductCategoryAction,
  getTenantCatalogCounts,
  getTenantCategories,
  restoreProductCategoryAction,
  restoreProductsAction,
  updateProductAction,
} from '@/features/catalog/server'
import { publishStorefrontDraftAction, saveStorefrontDraftAction } from '@/features/editor/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'
import { extractPgErrorInfo } from '@/lib/safe-action'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

let currentLocale: 'en' | 'id' = 'en'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: currentLocale } : undefined,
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

type Tier = 'instan' | 'pro_advanced' | 'pro_basic'

describe('catalog archive, restore, limits, and organization foreign keys (A1 to A8, G4, G6, F-16)', () => {
  const merchantId = crypto.randomUUID()
  const fixtures: TestTenantFixture[] = []

  beforeAll(async () => {
    await db.insert(user).values({
      id: merchantId,
      name: 'Archive Merchant',
      email: `archive-${Date.now()}@growfin.test`,
      emailVerified: true,
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    currentLocale = 'en'
  })

  afterAll(async () => {
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
    await db.delete(user).where(eq(user.id, merchantId))
  })

  async function tenantOn(tier: Tier) {
    const fixture = await createTestTenant({
      packageTier: tier,
      status: 'published',
      userId: merchantId,
    })
    fixtures.push(fixture)
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantId }),
    )
    return fixture
  }

  const render = async (slug: string) =>
    renderToStaticMarkup(await SitePage({ params: Promise.resolve({ slug }) }))

  async function seedProducts(tenantId: string, active: number, archived: number) {
    const rows = [
      ...Array.from({ length: active }, (_, idx) => ({
        name: `Aktif ${idx + 1}`,
        basePrice: 10_000,
        organizationId: tenantId,
        status: 'active' as const,
      })),
      ...Array.from({ length: archived }, (_, idx) => ({
        name: `Arsip ${idx + 1}`,
        basePrice: 10_000,
        organizationId: tenantId,
        status: 'archived' as const,
      })),
    ]
    return db.insert(products).values(rows).returning()
  }

  async function rowCount(tenantId: string) {
    const [row] = await db
      .select({ value: count() })
      .from(products)
      .where(eq(products.organizationId, tenantId))
    return row?.value ?? 0
  }

  it('a1: archiving keeps the row and hides it, restoring shows it again', async () => {
    const fixture = await tenantOn('pro_basic')
    const created = await createProductAction({ name: 'Kopi Arsip Uji', basePrice: 15_000 })
    const id = created.data?.id ?? ''
    expect(await render(fixture.slug)).toContain('Kopi Arsip Uji')

    expect(await archiveProductsAction({ productIds: [id] })).toEqual({ data: { updatedCount: 1 } })
    const [archived] = await db.select().from(products).where(eq(products.id, id))
    expect(archived?.status).toBe('archived')
    expect(await render(fixture.slug)).not.toContain('Kopi Arsip Uji')

    expect(await restoreProductsAction({ productIds: [id] })).toEqual({ data: { updatedCount: 1 } })
    const [restored] = await db.select().from(products).where(eq(products.id, id))
    expect(restored?.status).toBe('active')
    expect(await render(fixture.slug)).toContain('Kopi Arsip Uji')
  })

  it('a2: archiving a category hides the group but keeps the products and their category link', async () => {
    const fixture = await tenantOn('pro_basic')
    const category = await createProductCategoryAction({ name: 'Grup Rahasia Uji' })
    const categoryId = category.data?.id ?? ''
    const product = await createProductAction({
      name: 'Produk Dalam Grup',
      basePrice: 12_000,
      categoryId,
    })
    expect(await render(fixture.slug)).toContain('Grup Rahasia Uji')

    expect(await archiveProductCategoryAction({ categoryId })).toEqual({ data: { success: true } })
    const html = await render(fixture.slug)
    expect(html).toContain('Produk Dalam Grup')
    expect(html).not.toContain('Grup Rahasia Uji')

    const [row] = await db
      .select()
      .from(products)
      .where(eq(products.id, product.data?.id ?? ''))
    expect(row?.categoryId).toBe(categoryId)

    const listed = await getTenantCategories(fixture.tenantId, merchantId)
    expect(listed?.find(item => item.id === categoryId)?.archivedAt).toBeInstanceOf(Date)

    expect(await restoreProductCategoryAction({ categoryId })).toEqual({ data: { success: true } })
    expect(await render(fixture.slug)).toContain('Grup Rahasia Uji')
  })

  it('a3: bulk archive never removes rows', async () => {
    const fixture = await tenantOn('pro_basic')
    const seeded = await seedProducts(fixture.tenantId, 3, 0)
    const before = await rowCount(fixture.tenantId)

    const result = await archiveProductsAction({ productIds: seeded.map(row => row.id) })
    expect(result).toEqual({ data: { updatedCount: 3 } })
    expect(await rowCount(fixture.tenantId)).toBe(before)
    const statuses = await db
      .select({ status: products.status })
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(statuses.every(row => row.status === 'archived')).toBe(true)
  })

  it('a4: deleting an organization that has catalog and payments fails with a foreign key error', async () => {
    const fixture = await tenantOn('pro_basic')
    await seedProducts(fixture.tenantId, 1, 0)

    let code: string | undefined
    try {
      await db.delete(tenants).where(eq(tenants.id, fixture.tenantId))
    } catch (error) {
      code = extractPgErrorInfo(error).code
    }
    // RESTRICT raises restrict_violation (23001); only NO ACTION raises foreign_key_violation (23503).
    expect(code).toBe('23001')
    expect(await rowCount(fixture.tenantId)).toBe(1)
    const [stillThere] = await db.select().from(tenants).where(eq(tenants.id, fixture.tenantId))
    expect(stillThere).toBeDefined()
  })

  it('a5: editing variants archives the old rows instead of deleting them', async () => {
    const fixture = await tenantOn('pro_advanced')
    const created = await createProductAction({
      name: 'Produk Varian Uji',
      basePrice: 20_000,
      variants: [{ name: 'Ukuran', options: [{ label: 'S' }, { label: 'L' }] }],
    })
    const id = created.data?.id ?? ''
    const variantRows = () =>
      db.select().from(productVariants).where(eq(productVariants.productId, id))

    expect(await variantRows()).toHaveLength(1)

    // Same variants again: nothing changes.
    await updateProductAction({
      productId: id,
      variants: [{ name: 'Ukuran', options: [{ label: 'S' }, { label: 'L' }] }],
    })
    expect(await variantRows()).toHaveLength(1)

    await updateProductAction({
      productId: id,
      variants: [{ name: 'Warna', options: [{ label: 'Merah' }] }],
    })
    await updateProductAction({
      productId: id,
      variants: [{ name: 'Rasa', options: [{ label: 'Manis' }] }],
    })

    const all = await variantRows()
    expect(all).toHaveLength(3)
    expect(all.filter(row => row.archivedAt === null).map(row => row.name)).toEqual(['Rasa'])

    const html = await render(fixture.slug)
    expect(html).not.toContain('Warna')
    expect(html).not.toContain('Ukuran')
  })

  it('a6: a featured categories block that points at an archived category is skipped', async () => {
    const fixture = await tenantOn('pro_basic')
    const category = await createProductCategoryAction({ name: 'Kategori Pilihan Uji' })
    const categoryId = category.data?.id ?? ''
    await saveStorefrontDraftAction({
      blocks: [
        {
          id: 'sec-featured',
          type: 'featured_categories',
          content: { categoryIds: [categoryId] },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ] as unknown as StorefrontBlock[],
    })
    await publishStorefrontDraftAction()
    expect(await render(fixture.slug)).toContain('Kategori Pilihan Uji')

    await archiveProductCategoryAction({ categoryId })
    expect(await render(fixture.slug)).not.toContain('Kategori Pilihan Uji')
    const [published] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'published'),
        ),
      )
    expect(published).toBeDefined()
  })

  it.each([
    ['en', 'archived category'],
    ['id', 'kategori yang diarsipkan'],
  ] as const)(
    'a7: a slug owned by an archived category gives a clear error (%s)',
    async (locale, text) => {
      currentLocale = locale
      await tenantOn('pro_basic')
      const first = await createProductCategoryAction({
        name: 'Slug Dipakai',
        slug: `slug-${locale}`,
      })
      await archiveProductCategoryAction({ categoryId: first.data?.id ?? '' })

      const second = await createProductCategoryAction({ name: 'Lain', slug: `slug-${locale}` })
      const message = (second as { validationErrors?: { fieldErrors?: { slug?: string[] } } })
        .validationErrors?.fieldErrors?.slug?.[0]
      expect(message).toContain(text)
    },
  )

  it('a8: an empty website and legacy rows without archived_at count as zero and render', async () => {
    const fixture = await tenantOn('instan')
    expect(await getTenantCatalogCounts(fixture.tenantId)).toEqual({
      categoryCount: 0,
      productCount: 0,
    })
    expect(await render(fixture.slug)).toBeTypeOf('string')

    const [legacy] = await db
      .insert(categories)
      .values({ name: 'Lama', organizationId: fixture.tenantId, slug: 'lama' })
      .returning()
    expect(legacy?.archivedAt).toBeNull()
    expect((await getTenantCatalogCounts(fixture.tenantId)).categoryCount).toBe(1)
  })

  it('g4: archived products do not count toward the Instan limit of 20', async () => {
    const fixture = await tenantOn('instan')
    const seeded = await seedProducts(fixture.tenantId, 20, 3)

    const blocked = await createProductAction({ name: 'Produk ke-21', basePrice: 10_000 })
    expect(blocked.serverError).toContain('20')

    await archiveProductsAction({ productIds: [seeded[0].id] })
    const allowed = await createProductAction({ name: 'Produk ke-21', basePrice: 10_000 })
    expect(allowed.data).toBeDefined()
  })

  it('g6: restoring at the plan limit is refused by every path', async () => {
    const fixture = await tenantOn('instan')
    const seeded = await seedProducts(fixture.tenantId, 20, 2)
    const archivedIds = seeded.filter(row => row.status === 'archived').map(row => row.id)

    const single = await restoreProductsAction({ productIds: [archivedIds[0]] })
    expect(single.serverError).toContain('20')
    const bulk = await restoreProductsAction({ productIds: archivedIds })
    expect(bulk.serverError).toContain('20')
    const viaStatus = await bulkUpdateProductsAction({
      operation: { type: 'status', status: 'active' },
      productIds: [archivedIds[0]],
    })
    expect(viaStatus.serverError).toContain('20')
    const viaUpdate = await updateProductAction({ productId: archivedIds[0], status: 'draft' })
    expect(viaUpdate.serverError).toContain('20')

    const [stillArchived] = await db.select().from(products).where(eq(products.id, archivedIds[0]))
    expect(stillArchived?.status).toBe('archived')

    await archiveProductsAction({ productIds: [seeded[0].id] })
    const ok = await restoreProductsAction({ productIds: [archivedIds[0]] })
    expect(ok.data).toEqual({ updatedCount: 1 })
  })

  it('g6: restoring a category at the category limit is refused', async () => {
    const fixture = await tenantOn('instan')
    const rows = await db
      .insert(categories)
      .values(
        Array.from({ length: 6 }, (_, idx) => ({
          name: `Kat ${idx}`,
          archivedAt: idx === 5 ? new Date() : null,
          organizationId: fixture.tenantId,
          slug: `kat-${idx}`,
        })),
      )
      .returning()
    const archived = rows.find(row => row.archivedAt !== null)
    const refused = await restoreProductCategoryAction({ categoryId: archived?.id ?? '' })
    expect(refused.serverError).toContain('5')
  })

  it('f-16: the limit check and the insert share one locked transaction, so a burst stops at the limit', async () => {
    // The PGlite socket server used by integration tests is a single database session, so parallel
    // connections cannot be simulated here. The burst is therefore sequential; true parallelism is
    // covered by the row lock in lockTenantForCatalogWrite and the owner check on real Postgres.
    const fixture = await tenantOn('instan')
    await seedProducts(fixture.tenantId, 18, 0)

    const results = []
    for (let idx = 0; idx < 5; idx += 1) {
      results.push(await createProductAction({ name: `Beruntun ${idx}`, basePrice: 10_000 }))
    }
    expect(results.filter(result => result.data !== undefined)).toHaveLength(2)
    expect((await getTenantCatalogCounts(fixture.tenantId)).productCount).toBe(20)
  })
})
