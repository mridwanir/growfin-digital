import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { inArray } from 'drizzle-orm'
import { NextIntlClientProvider } from 'next-intl'
import { notFound, redirect } from 'next/navigation'
import crypto from 'node:crypto'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import EditProductPage from '@/app/(dashboard)/(workspace)/dashboard/products/[id]/edit/page'
import NewProductPage from '@/app/(dashboard)/(workspace)/dashboard/products/new/page'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { auth } from '@/lib/auth/server'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn(),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

const mockGetLocale = vi.fn(async () => 'en')

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/dashboard/products/new'),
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

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}))

vi.mock('next-intl/server', () => ({
  setRequestLocale: vi.fn(),
  getLocale: () => mockGetLocale(),
}))

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'en' | 'id'
  timeZone: string
}>

describe('Product create and edit RSC routes (/dashboard/products/new & /[id]/edit)', () => {
  const merchantUserId = crypto.randomUUID()
  const otherUserId = crypto.randomUUID()
  const zeroTenantUserId = crypto.randomUUID()

  let belowCapTenant: TestTenantFixture
  let atCapTenant: TestTenantFixture
  let otherTenant: TestTenantFixture
  let belowCapProductId: string
  let grandfatheredProductId: string
  let otherTenantProductId: string

  beforeAll(async () => {
    const seed = Date.now().toString(36)

    await db.insert(user).values({
      id: zeroTenantUserId,
      name: 'Zero Tenant User',
      email: `zero-${seed}@growfin.test`,
      emailVerified: true,
    })

    // 1. Draft preview tenant below cap (cap = 7, has 1 product)
    belowCapTenant = await createTestTenant({
      name: 'Kopi Ruang Bawah',
      packageTier: null,
      slug: `kopi-ruang-bawah-${seed}`,
      status: 'draft',
      userId: merchantUserId,
    })

    const [category] = await db
      .insert(categories)
      .values({
        name: 'Manual Brew',
        organizationId: belowCapTenant.tenantId,
        slug: 'manual-brew',
      })
      .returning()
    const [createdBelowCap] = await db
      .insert(products)
      .values({
        name: 'V60 Ethiopia',
        basePrice: 32000,
        categoryId: category.id,
        organizationId: belowCapTenant.tenantId,
        sku: 'V60-ETH',
        status: 'active',
      })
      .returning({ id: products.id })
    belowCapProductId = createdBelowCap.id

    // 2. Draft preview tenant OVER cap (cap = 7, has 8 grandfathered products)
    atCapTenant = await createTestTenant({
      name: 'Kopi Batas Maks',
      packageTier: null,
      slug: `kopi-batas-maks-${seed}`,
      status: 'draft',
      userId: merchantUserId,
    })

    const seededRows = await db
      .insert(products)
      .values(
        Array.from({ length: 8 }, (_, index) => ({
          name: `Grandfathered Item ${index + 1}`,
          basePrice: 20000 + index * 1000,
          organizationId: atCapTenant.tenantId,
          sortOrder: index,
          status: 'active' as const,
        })),
      )
      .returning({ id: products.id })
    grandfatheredProductId = seededRows[0].id

    // 3. Another merchant's tenant
    otherTenant = await createTestTenant({
      name: 'Toko Sebelah',
      packageTier: 'starter',
      slug: `toko-sebelah-${seed}`,
      status: 'published',
      userId: otherUserId,
    })
    const [otherProd] = await db
      .insert(products)
      .values({
        name: 'Teh Tarik',
        basePrice: 15000,
        organizationId: otherTenant.tenantId,
        status: 'active',
      })
      .returning({ id: products.id })
    otherTenantProductId = otherProd.id
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockReturnValue(undefined)
    mockGetLocale.mockResolvedValue('en')
  })

  afterAll(async () => {
    await belowCapTenant?.cleanup()
    await atCapTenant?.cleanup()
    await otherTenant?.cleanup()
    await db.delete(user).where(inArray(user.id, [merchantUserId, otherUserId, zeroTenantUserId]))
  })

  it('redirects unauthenticated requests to /login and zero-tenant users to /onboarding', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    await expect(NewProductPage()).rejects.toThrow('NEXT_REDIRECT:/login')
    expect(redirect).toHaveBeenCalledWith('/login')

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: null, userId: zeroTenantUserId }),
    )
    await expect(NewProductPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
    expect(redirect).toHaveBeenCalledWith('/onboarding')
  })

  it('renders ProductForm on /dashboard/products/new when below maxProducts cap', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: belowCapTenant.tenantId,
        userId: merchantUserId,
      }),
    )

    const element = await NewProductPage()
    const html = renderToStaticMarkup(
      React.createElement(IntlProvider, { locale: 'en', timeZone: 'Asia/Jakarta' }, element),
    )
    expect(html).toContain('Add product')
    expect(html).toContain('Basic information')
    expect(html).toContain('Uncategorized')
    expect(html).toContain('Publish product')
    expect(html).not.toContain('Product limit reached')
  })

  it('renders capacity gate Card without ProductForm on /dashboard/products/new when at or above maxProducts', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: atCapTenant.tenantId, userId: merchantUserId }),
    )

    const element = await NewProductPage()
    const html = renderToStaticMarkup(
      React.createElement(IntlProvider, { locale: 'en', timeZone: 'Asia/Jakarta' }, element),
    )

    expect(html).toContain('Product limit reached')
    expect(html).toContain('Your Draft plan supports up to 7 products.')
    expect(html).toContain('/dashboard/settings?tab=billing')
    expect(html).toContain('/dashboard/products')
    expect(html).toContain('Upgrade plan')
    expect(html).toContain('Back to products')
    expect(html).not.toContain('Publish product')
  })

  it('renders ProductForm on /dashboard/products/[id]/edit for grandfathered product even when over cap', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: atCapTenant.tenantId, userId: merchantUserId }),
    )

    const element = await EditProductPage({
      params: Promise.resolve({ id: grandfatheredProductId }),
    })
    const html = renderToStaticMarkup(
      React.createElement(IntlProvider, { locale: 'en', timeZone: 'Asia/Jakarta' }, element),
    )

    expect(html).toContain('Edit product')
    expect(html).toContain('Grandfathered Item 1')
    expect(html).toContain('Save changes')
    expect(html).toContain('Delete product')
    expect(html).not.toContain('Product limit reached')
  })

  it('renders existing product details on /dashboard/products/[id]/edit when below cap', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: belowCapTenant.tenantId,
        userId: merchantUserId,
      }),
    )

    const element = await EditProductPage({
      params: Promise.resolve({ id: belowCapProductId }),
    })
    const html = renderToStaticMarkup(
      React.createElement(IntlProvider, { locale: 'en', timeZone: 'Asia/Jakarta' }, element),
    )

    expect(html).toContain('V60 Ethiopia')
    expect(html).toContain('V60-ETH')
    expect(html).toContain('Manual Brew')
  })

  it('calls notFound() on /dashboard/products/[id]/edit for invalid UUID, missing product, or another tenant product', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: belowCapTenant.tenantId,
        userId: merchantUserId,
      }),
    )
    await expect(
      EditProductPage({ params: Promise.resolve({ id: 'not-a-uuid' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(1)

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: belowCapTenant.tenantId,
        userId: merchantUserId,
      }),
    )
    await expect(
      EditProductPage({ params: Promise.resolve({ id: crypto.randomUUID() }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(2)

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({
        activeOrganizationId: belowCapTenant.tenantId,
        userId: merchantUserId,
      }),
    )
    await expect(
      EditProductPage({ params: Promise.resolve({ id: otherTenantProductId }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(3)
  })
})
