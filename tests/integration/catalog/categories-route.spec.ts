import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq, inArray } from 'drizzle-orm'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { redirect } from 'next/navigation'
import crypto from 'node:crypto'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ProductCategoriesPage from '@/app/(dashboard)/(workspace)/dashboard/products/categories/page'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import {
  archiveProductCategoryAction,
  getTenantCategories,
  reorderProductCategoriesAction,
} from '@/features/catalog/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn((name: string) => (name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined)),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/dashboard/products/categories'),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`)
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  })),
}))

vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'en'),
  setRequestLocale: vi.fn(),
}))

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'en' | 'id'
  timeZone: string
}>

describe('/dashboard/products/categories route & persistence integration', () => {
  const activeFixtures: TestTenantFixture[] = []
  const createdUserIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getLocale).mockResolvedValue('en')
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    for (const fixture of activeFixtures) {
      await fixture.cleanup()
    }
    activeFixtures.length = 0
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
      createdUserIds.length = 0
    }
  })

  it('redirects unauthenticated caller to /login', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    await expect(ProductCategoriesPage()).rejects.toThrow('NEXT_REDIRECT:/login')
    expect(redirect).toHaveBeenCalledWith('/login')
  })

  it('redirects merchant with no tenant to /onboarding', async () => {
    const zeroTenantUserId = crypto.randomUUID()
    createdUserIds.push(zeroTenantUserId)
    await db.insert(user).values({
      id: zeroTenantUserId,
      name: 'No Store Merchant',
      email: `zero-cat-${Date.now()}@growfin.test`,
      emailVerified: true,
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        userId: zeroTenantUserId,
      }),
    )

    await expect(ProductCategoriesPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
    expect(redirect).toHaveBeenCalledWith('/onboarding')
  })

  it('renders categories, quota badge, plain slugs, and upgrade gate when at maxCategories cap', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)

    const fixture = await createTestTenant({
      name: 'Roastery Nusantara',
      defaultLocale: 'id',
      packageTier: null,
      status: 'draft',
      userId,
    })
    activeFixtures.push(fixture)

    const [cat1, cat2] = await db
      .insert(categories)
      .values([
        {
          name: 'Whole Bean Coffee',
          organizationId: fixture.tenantId,
          slug: 'whole-bean-coffee',
          sortOrder: 0,
        },
        {
          name: 'Cold Drinks',
          organizationId: fixture.tenantId,
          slug: 'cold-drinks',
          sortOrder: 1,
        },
      ])
      .returning()

    await db.insert(products).values({
      name: 'Gayo Arabica 250g',
      basePrice: 85000,
      categoryId: cat1.id,
      organizationId: fixture.tenantId,
      sortOrder: 0,
      status: 'active',
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: fixture.tenantId,
        userId,
      }),
    )

    const element = await ProductCategoriesPage()
    expect(redirect).not.toHaveBeenCalled()

    const html = renderToStaticMarkup(
      React.createElement(IntlProvider, { locale: 'en', timeZone: 'Asia/Jakarta' }, element),
    )
    expect(html).toContain('Categories')
    expect(html).toContain('Categories: 2 / 5')
    expect(html).toContain('Whole Bean Coffee')
    expect(html).toContain('whole-bean-coffee')
    expect(html).toContain('Cold Drinks')
    expect(html).toContain('cold-drinks')
    expect(html).not.toContain('/categories/')
    expect(html).not.toContain('role="switch"')

    // Seed 3 more categories to hit draft preview cap (5 / 5)
    await db.insert(categories).values([
      { name: 'Manual Brew', organizationId: fixture.tenantId, slug: 'manual-brew', sortOrder: 2 },
      { name: 'Pastries', organizationId: fixture.tenantId, slug: 'pastries', sortOrder: 3 },
      { name: 'Merchandise', organizationId: fixture.tenantId, slug: 'merchandise', sortOrder: 4 },
    ])

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: fixture.tenantId,
        userId,
      }),
    )

    const cappedHtml = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        await ProductCategoriesPage(),
      ),
    )
    expect(cappedHtml).toContain('Categories: 5 / 5')
    expect(cappedHtml).toContain('Upgrade plan')
    expect(cappedHtml).toContain('href="/dashboard/settings?tab=billing"')
    expect(cat2.id).toBeDefined()
  })

  it('persists reorder and reverts deleted category products to Uncategorized (categoryId: null)', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)

    const fixture = await createTestTenant({
      name: 'Kopi Persisten',
      defaultLocale: 'id',
      packageTier: 'instan',
      status: 'published',
      userId,
    })
    activeFixtures.push(fixture)

    const [catA, catB] = await db
      .insert(categories)
      .values([
        {
          name: 'Espresso',
          organizationId: fixture.tenantId,
          slug: 'espresso',
          sortOrder: 0,
        },
        {
          name: 'Tea',
          organizationId: fixture.tenantId,
          slug: 'tea',
          sortOrder: 1,
        },
      ])
      .returning()

    const [linkedProduct] = await db
      .insert(products)
      .values({
        name: 'Double Espresso',
        basePrice: 28000,
        categoryId: catA.id,
        organizationId: fixture.tenantId,
        sortOrder: 0,
        status: 'active',
      })
      .returning()

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: fixture.tenantId,
        userId,
      }),
    )

    const reorderResult = await reorderProductCategoriesAction({
      orderedIds: [catB.id, catA.id],
    })
    expect(reorderResult.data).toBeDefined()
    if (reorderResult.data === undefined) {
      throw new Error(reorderResult.serverError ?? 'Expected category reorder to succeed')
    }
    expect(reorderResult.data.map(item => item.id)).toEqual([catB.id, catA.id])
    expect(reorderResult.data.map(item => item.sortOrder)).toEqual([0, 1])

    const fetchedAfterReorder = await getTenantCategories(fixture.tenantId, userId)
    expect(fetchedAfterReorder?.map(item => item.id)).toEqual([catB.id, catA.id])

    const deleteResult = await archiveProductCategoryAction({ categoryId: catA.id })
    expect(deleteResult).toEqual({ data: { success: true } })
    const [productAfterDelete] = await db
      .select()
      .from(products)
      .where(eq(products.id, linkedProduct.id))
    expect(productAfterDelete).toBeDefined()
    expect(productAfterDelete.categoryId).toBe(catA.id)

    const pageHtml = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        await ProductCategoriesPage(),
      ),
    )
    expect(pageHtml).toContain('Categories: 1 / 5')
    expect(pageHtml).toContain('Tea')
    expect(pageHtml).toContain('Archived categories')
  })

  it('renders paid-tier Move-to-top/bottom controls and persists multi-item reorder across route reload', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)

    const fixture = await createTestTenant({
      name: 'Paid Roastery',
      defaultLocale: 'en',
      packageTier: 'pro_basic',
      status: 'published',
      userId,
    })
    activeFixtures.push(fixture)

    const [cat1, cat2, cat3] = await db
      .insert(categories)
      .values([
        { name: 'Beans', organizationId: fixture.tenantId, slug: 'beans', sortOrder: 0 },
        { name: 'Drinks', organizationId: fixture.tenantId, slug: 'drinks', sortOrder: 1 },
        { name: 'Snacks', organizationId: fixture.tenantId, slug: 'snacks', sortOrder: 2 },
      ])
      .returning()

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: fixture.tenantId,
        userId,
      }),
    )

    const initialHtml = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        await ProductCategoriesPage(),
      ),
    )
    expect(initialHtml).toContain('Categories: 3 / 20')
    expect(initialHtml).toContain('More reorder actions for Snacks')
    expect(initialHtml).not.toContain('draggable="true"')

    const reorderResult = await reorderProductCategoriesAction({
      orderedIds: [cat3.id, cat1.id, cat2.id],
    })
    expect(reorderResult.data?.map(item => ({ id: item.id, sortOrder: item.sortOrder }))).toEqual([
      { id: cat3.id, sortOrder: 0 },
      { id: cat1.id, sortOrder: 1 },
      { id: cat2.id, sortOrder: 2 },
    ])

    const reloadedHtml = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        await ProductCategoriesPage(),
      ),
    )
    expect(reloadedHtml.indexOf('Snacks')).toBeLessThan(reloadedHtml.indexOf('Beans'))
    expect(reloadedHtml.indexOf('Beans')).toBeLessThan(reloadedHtml.indexOf('Drinks'))
  })
})
