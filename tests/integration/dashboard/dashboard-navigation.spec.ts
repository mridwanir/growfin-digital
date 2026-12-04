import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type * as DropdownMenuModule from '@/components/ui/dropdown-menu'

import { eq, inArray } from 'drizzle-orm'
import { NextIntlClientProvider, useMessages } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { redirect } from 'next/navigation'
import crypto from 'node:crypto'
import { NuqsTestingAdapter, withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import CampaignsPage from '@/app/(dashboard)/(workspace)/dashboard/campaigns/page'
import CustomersPage from '@/app/(dashboard)/(workspace)/dashboard/customers/page'
import DiscountsPage from '@/app/(dashboard)/(workspace)/dashboard/discounts/page'
import OrdersPage from '@/app/(dashboard)/(workspace)/dashboard/orders/page'
import DashboardPage from '@/app/(dashboard)/(workspace)/dashboard/page'
import TenantProductsPage from '@/app/(dashboard)/(workspace)/dashboard/products/page'
import TenantSettingsPage from '@/app/(dashboard)/(workspace)/dashboard/settings/page'
import DashboardLayout from '@/app/(dashboard)/(workspace)/layout'
import StorefrontEditorPage from '@/app/(dashboard)/dashboard/editor/page'
import { SidebarProvider } from '@/components/ui/sidebar'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { session as sessionTable, user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { resolveActiveTenantContext } from '@/features/auth/server'
import { DashboardSidebar, NavMain, TenantSwitcher } from '@/features/dashboard'
import { createTestDashboardSidebarLabels } from '@/features/dashboard/__fixtures__/labels'
import {
  DashboardGuard,
  DashboardOverview,
  getDashboardOverviewData,
} from '@/features/dashboard/server'
import { auth } from '@/lib/auth/server'
import { env } from '@/lib/env'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

let currentPathname = ''

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn(),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => currentPathname),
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
  getLocale: vi.fn(async () => 'id'),
  setRequestLocale: vi.fn(),
}))

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'en' | 'id'
  messages?: null
  timeZone: string
}>

vi.mock('@/components/ui/dropdown-menu', async importOriginal => {
  const actual = await importOriginal<typeof DropdownMenuModule>()
  return {
    ...actual,
    DropdownMenuContent: ({
      children,
      className,
    }: {
      children: React.ReactNode
      className?: string
    }) => React.createElement('div', { className, 'data-slot': 'dropdown-menu-content' }, children),
  }
})

describe('Dashboard Navigation Integration Seam', () => {
  const singleUserId = crypto.randomUUID()
  const multiUserId = crypto.randomUUID()
  const zeroUserId = crypto.randomUUID()
  const unauthorizedUserId = crypto.randomUUID()

  let singleTenantFixture: TestTenantFixture
  let multiTenantFixture1: TestTenantFixture
  let multiTenantFixture2: TestTenantFixture
  let unauthorizedTenantFixture: TestTenantFixture

  beforeAll(async () => {
    await db.insert(user).values([
      {
        id: singleUserId,
        name: 'Single Store Merchant',
        email: `single-merchant-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
      {
        id: multiUserId,
        name: 'Multi Store Merchant',
        email: `multi-merchant-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
      {
        id: zeroUserId,
        name: 'Zero Store Merchant',
        email: `zero-merchant-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
      {
        id: unauthorizedUserId,
        name: 'Unauthorized Merchant',
        email: `unauthorized-merchant-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
    ])

    const seed = Date.now().toString(36)

    singleTenantFixture = await createTestTenant({
      name: 'Kopi Toko Djawa',
      address: 'Jl. Riau No. 45',
      category: 'Food & Beverage',
      city: 'Bandung',
      customDomain: 'kopitokodjawa.com',
      packageTier: 'growth',
      phone: '081234567890',
      slug: `kopi-toko-djawa-${seed}`,
      status: 'published',
      userId: singleUserId,
      brandingContent: {
        socialLinks: {
          instagram: {
            active: true,
            url: 'https://instagram.com/kopitokodjawa',
          },
        },
      },
    })

    const [singleCategory] = await db
      .insert(categories)
      .values({
        name: 'Minuman Kopi',
        organizationId: singleTenantFixture.tenantId,
        slug: 'minuman-kopi',
      })
      .returning()
    const [singleProduct] = await db
      .insert(products)
      .values({
        name: 'Es Kopi Awan',
        basePrice: 25000,
        categoryId: singleCategory.id,
        organizationId: singleTenantFixture.tenantId,
        sortOrder: 0,
      })
      .returning()

    await db.insert(analyticsEvents).values([
      {
        acquisition: { source: 'instagram' },
        createdAt: new Date(),
        event: 'page_view',
        organizationId: singleTenantFixture.tenantId,
        visitorHash: 'hash-single-1',
      },
      {
        createdAt: new Date(),
        event: 'product_click',
        eventData: { categoryId: singleCategory.id, productId: singleProduct.id },
        organizationId: singleTenantFixture.tenantId,
        visitorHash: 'hash-single-1',
      },
      {
        createdAt: new Date(),
        event: 'checkout_start',
        organizationId: singleTenantFixture.tenantId,
        visitorHash: 'hash-single-1',
      },
      {
        acquisition: { source: 'instagram' },
        createdAt: new Date(),
        event: 'checkout_complete',
        organizationId: singleTenantFixture.tenantId,
        visitorHash: 'hash-single-1',
        eventData: {
          itemCount: 2,
          items: [{ productId: singleProduct.id, quantity: 2 }],
          transactionIntent: 'direct_order',
        },
      },
    ])

    multiTenantFixture1 = await createTestTenant({
      name: 'Batik Semar Solo',
      address: 'Jl. Slamet Riyadi No. 10',
      category: 'Retail & Fashion',
      city: 'Surakarta',
      customDomain: 'batiksemar.id',
      packageTier: 'starter',
      phone: '082198765432',
      slug: `batik-semar-solo-${seed}`,
      status: 'published',
      userId: multiUserId,
    })

    const [multiCategory] = await db
      .insert(categories)
      .values({
        name: 'Batik Pria',
        organizationId: multiTenantFixture1.tenantId,
        slug: 'batik-pria',
      })
      .returning()
    await db.insert(products).values({
      name: 'Kemeja Batik Tulis',
      basePrice: 350000,
      categoryId: multiCategory.id,
      organizationId: multiTenantFixture1.tenantId,
      sortOrder: 0,
    })

    multiTenantFixture2 = await createTestTenant({
      name: 'Warung Bu Kris',
      address: 'Jl. Manyar Kertoarjo No. 20',
      category: 'Food & Beverage',
      city: 'Surabaya',
      packageTier: null,
      phone: '081345678901',
      slug: `warung-bu-kris-${seed}`,
      status: 'draft',
      userId: multiUserId,
    })

    unauthorizedTenantFixture = await createTestTenant({
      name: 'Toko Lain Milik Merchant Beda',
      address: 'Jl. Thamrin No. 1',
      category: 'Services',
      city: 'Jakarta',
      packageTier: null,
      phone: '081987654321',
      slug: `toko-lain-${seed}`,
      status: 'published',
      userId: unauthorizedUserId,
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    currentPathname = ''
    mockCookieStore.get.mockReturnValue(undefined)
    mockCookieStore.set.mockClear()
  })

  afterAll(async () => {
    await singleTenantFixture?.cleanup()
    await multiTenantFixture1?.cleanup()
    await multiTenantFixture2?.cleanup()
    await unauthorizedTenantFixture?.cleanup()
    await db
      .delete(user)
      .where(inArray(user.id, [singleUserId, multiUserId, zeroUserId, unauthorizedUserId]))
  })

  describe('unauthenticated caller access protection across all dashboard routes', () => {
    it('redirects unauthenticated caller from DashboardLayout to /login', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Child Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects unauthenticated caller from /dashboard to /login', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects unauthenticated caller from /dashboard/editor to /login', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(StorefrontEditorPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects unauthenticated caller from /dashboard/products to /login', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(TenantProductsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects unauthenticated caller from /dashboard/settings to /login', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(TenantSettingsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects session with empty userId to /login across dashboard views', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValue(
        createMerchantSession({
          userId: '',
        }),
      )

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      await expect(StorefrontEditorPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      await expect(TenantProductsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      await expect(TenantSettingsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
    })
  })

  describe('zero-tenant merchant redirection to /onboarding', () => {
    it('redirects zero-tenant caller from DashboardLayout to /onboarding', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroUserId }),
      )

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects zero-tenant caller from /dashboard to /onboarding', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroUserId }),
      )

      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects zero-tenant caller from /dashboard/editor to /onboarding', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroUserId }),
      )

      await expect(StorefrontEditorPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects zero-tenant caller from /dashboard/products to /onboarding', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroUserId }),
      )

      await expect(TenantProductsPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects zero-tenant caller from /dashboard/settings to /onboarding', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroUserId }),
      )

      await expect(TenantSettingsPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })
  })

  describe('flat session-scoped routes and active store context resolution', () => {
    it('renders single-tenant overview page at /dashboard with ?range=30d default, greeting, badges, behavioral KPIs, and customDomain Open Storefront link', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          name: 'Single Store Merchant',
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )

      const element = await DashboardPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
      expect(html).toContain('Halo, Single Store Merchant!')
      expect(html).toContain('Beranda')
      expect(html).toContain('Ringkasan')
      expect(html).toContain('30 hari terakhir')
      expect(html).toContain('Ekspor CSV')
      expect(html).toContain(singleTenantFixture.tenant.name)
      expect(html).toContain('https://kopitokodjawa.com')
      expect(html).toContain('Bandung')
      expect(html).toContain('081234567890')
      expect(html).toContain('Siap (+62)')
      expect(html).not.toContain('Growth')
      expect(html).toContain('Tayangan Etalase')
      expect(html).toContain('Visitor Hash')
      expect(html).toContain('Pengiriman WhatsApp')
      expect(html).toContain('1 mulai checkout')
      expect(html).toContain('Tingkat Konversi')
      expect(html).toContain('100%')
      expect(html).toContain('Aktivitas Etalase')
      expect(html).toContain('Minat Kategori')
      expect(html).toContain('Minuman Kopi')
      expect(html).toContain('Sumber Kunjungan')
      expect(html).toContain('Media Sosial')
      expect(html).toContain('Corong Checkout')
      expect(html).toContain('Profil &amp; Kesiapan Etalase')
      expect(html).toContain('Produk Paling Populer')
      expect(html).toContain('Es Kopi Awan')
      expect(html).toContain('Rp 25.000')
      expect(html).not.toContain('Total Revenue')
      expect(html).not.toContain('Average Order Value')
      expect(html).not.toContain('Items Sold')
      expect(html).toContain('href="/dashboard/products"')
      expect(html).toContain('href="/dashboard/settings"')
      expect(html).not.toContain('href="/dashboard/editor"')
      expect(html).not.toContain(`/dashboard/${singleTenantFixture.slug}`)
      expect(html).toContain('href="https://kopitokodjawa.com"')
      expect(html).not.toContain('/dashboard/settings?tab=billing')
    })

    it('supports ?range= searchParams and returns overview tenant projections with Date | null fields and omitted timestamps', async () => {
      vi.spyOn(auth, 'getSession')
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

      const overviewDto = await getDashboardOverviewData('7d')
      expect(overviewDto.range).toBe('7d')
      expect(overviewDto.userName).toBe('Test Merchant')
      expect(overviewDto.tenant.id).toBe(singleTenantFixture.tenantId)
      expect(overviewDto.tenant.siteActiveUntil).toBeNull()
      expect(overviewDto.tenant.domainActiveUntil).toBeNull()
      expect('createdAt' in overviewDto.tenant).toBe(false)
      expect('updatedAt' in overviewDto.tenant).toBe(false)
      expect(overviewDto.metrics.kpis.whatsappDispatches).toBe(1)

      const element = await DashboardPage({
        searchParams: Promise.resolve({ range: 'today' }),
      })
      const TodayAdapter = withNuqsTestingAdapter({ searchParams: { range: 'today' } })
      const html = renderToStaticMarkup(React.createElement(TodayAdapter, null, element))
      expect(html).toContain('Hari ini')

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )
      const fallbackElement = await DashboardPage({
        searchParams: Promise.resolve({ range: 'invalid' }),
      })
      const InvalidAdapter = withNuqsTestingAdapter({ searchParams: { range: 'invalid' } })
      const fallbackHtml = renderToStaticMarkup(
        React.createElement(InvalidAdapter, null, fallbackElement),
      )
      expect(fallbackHtml).toContain('30 hari terakhir')
    })

    it('renders storefront editor at flat route /dashboard/editor for active store', async () => {
      vi.spyOn(auth, 'getSession')
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

      const element = await DashboardGuard({
        children: await StorefrontEditorPage(),
      })
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(
        React.createElement(IntlProvider, { locale: 'id', timeZone: 'Asia/Jakarta' }, element),
      )
      expect(html).toContain(singleTenantFixture.slug)
      expect(html).toContain('h-dvh')
      expect(html).not.toContain('data-slot="sidebar"')
    })

    it('renders catalog page at flat route /dashboard/products for active store', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )

      const element = await TenantProductsPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(
        React.createElement(
          IntlProvider,
          { locale: 'id', timeZone: 'Asia/Jakarta' },
          React.createElement(NuqsTestingAdapter, null, element),
        ),
      )
      expect(html).toContain('Produk')
      expect(html).toContain('Total Produk')
      expect(html).toContain('Minuman Kopi')
      expect(html).toContain('Es Kopi Awan')
      expect(html).not.toContain('Batik Pria')
      expect(html).not.toContain('?tenant=')
    })

    it('renders settings page at flat route /dashboard/settings for active store', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )

      const element = await TenantSettingsPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(
        React.createElement(
          IntlProvider,
          { locale: 'id', timeZone: 'Asia/Jakarta' },
          React.createElement(NuqsTestingAdapter, null, element),
        ),
      )
      expect(html).toContain(`Pengaturan Bisnis: ${singleTenantFixture.tenant.name}`)
      expect(html).toContain('Jl. Riau No. 45')
      expect(html).toContain('Bandung')
      expect(html).toContain('+62')
      expect(html).toContain('81234567890')
      expect(html).not.toContain('?tenant=')
    })
  })

  describe('active tenant context resolution fail-closed behavior', () => {
    it('resolves active store from session.activeOrganizationId without writing cookies', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: multiTenantFixture2.tenantId,
          userId: multiUserId,
        }),
      )

      const element = await DashboardPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()
      expect(mockCookieStore.set).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
      expect(html).toContain(multiTenantFixture2.tenant.name)
      expect(html).toContain(multiTenantFixture2.slug)
      expect(html).toContain('Surabaya')
      expect(html).toContain('081345678901')
      expect(html).toContain(`href="/preview/${multiTenantFixture2.slug}"`)
      expect(html).toContain(`${multiTenantFixture2.slug}.${env.NEXT_PUBLIC_BASE_DOMAIN}`)
      expect(html).toContain('href="/dashboard/settings?tab=billing"')
      expect(html).not.toContain(multiTenantFixture1.tenant.name)
    })

    it('fails closed without cookie or session mutations when session activeOrganizationId is null even if cookie is set', async () => {
      mockCookieStore.get.mockImplementation((name: string) => {
        if (
          name === 'better-auth.active_organization_id' ||
          name === '__Secure-better-auth.active_organization_id'
        ) {
          return { name, value: multiTenantFixture1.tenantId }
        }
        return undefined
      })

      const sessionFixture = createMerchantSession({
        activeOrganizationId: null,
        userId: multiUserId,
      })
      await db.insert(sessionTable).values({
        id: sessionFixture.data!.session.id,
        activeOrganizationId: null,
        expiresAt: sessionFixture.data!.session.expiresAt,
        token: sessionFixture.data!.session.token,
        userId: multiUserId,
      })

      try {
        vi.spyOn(auth, 'getSession').mockResolvedValueOnce(sessionFixture)
        const result = await resolveActiveTenantContext()
        expect(result).toEqual({ status: 'no_tenant' })
        expect(mockCookieStore.get).not.toHaveBeenCalled()
        expect(mockCookieStore.set).not.toHaveBeenCalled()

        const [persistedSession] = await db
          .select()
          .from(sessionTable)
          .where(eq(sessionTable.id, sessionFixture.data!.session.id))
        expect(persistedSession?.activeOrganizationId).toBeNull()

        vi.spyOn(auth, 'getSession').mockResolvedValueOnce(sessionFixture)
        await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
        expect(redirect).toHaveBeenCalledWith('/onboarding')
      } finally {
        await db.delete(sessionTable).where(eq(sessionTable.id, sessionFixture.data!.session.id))
      }
    })

    it('fails closed when session activeOrganizationId is not owned by the authenticated user', async () => {
      const sessionFixture = createMerchantSession({
        activeOrganizationId: singleTenantFixture.tenantId,
        userId: multiUserId,
      })
      await db.insert(sessionTable).values({
        id: sessionFixture.data!.session.id,
        activeOrganizationId: singleTenantFixture.tenantId,
        expiresAt: sessionFixture.data!.session.expiresAt,
        token: sessionFixture.data!.session.token,
        userId: multiUserId,
      })

      try {
        vi.spyOn(auth, 'getSession').mockResolvedValueOnce(sessionFixture)
        const result = await resolveActiveTenantContext()
        expect(result).toEqual({ status: 'no_tenant' })
        expect(mockCookieStore.set).not.toHaveBeenCalled()

        const [persistedSession] = await db
          .select()
          .from(sessionTable)
          .where(eq(sessionTable.id, sessionFixture.data!.session.id))
        expect(persistedSession?.activeOrganizationId).toBe(singleTenantFixture.tenantId)

        vi.spyOn(auth, 'getSession').mockResolvedValueOnce(sessionFixture)
        await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
        expect(redirect).toHaveBeenCalledWith('/onboarding')
      } finally {
        await db.delete(sessionTable).where(eq(sessionTable.id, sessionFixture.data!.session.id))
      }
    })

    it('isolates product catalog data between different active stores of the same merchant', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: multiTenantFixture1.tenantId,
          userId: multiUserId,
        }),
      )

      const element = await TenantProductsPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(
        React.createElement(
          IntlProvider,
          { locale: 'id', timeZone: 'Asia/Jakarta' },
          React.createElement(NuqsTestingAdapter, null, element),
        ),
      )
      expect(html).toContain('Produk')
      expect(html).toContain('Total Produk')
      expect(html).toContain('Batik Pria')
      expect(html).toContain('Kemeja Batik Tulis')
      expect(html).not.toContain('Es Kopi Awan')
    })
  })

  describe('dashboard sidebar and layout shell integration', () => {
    it('renders layout shell with persistent sidebar, store header, skip link, and view content', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )

      currentPathname = '/dashboard'

      const element = await DashboardLayout({
        children: React.createElement(
          'div',
          { id: 'custom-view-content' },
          'Custom Tenant Dashboard View',
        ),
      })

      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(element)

      expect(html).toContain('data-slot="sidebar"')
      expect(html).toContain('--sidebar-width:15rem')
      expect(html).toContain('data-slot="sidebar-trigger"')
      expect(html).toContain('md:hidden')
      expect(html).toContain('h-14')
      expect(html).not.toContain('h-16')
      expect(html).toContain('data-slot="sidebar-inset"')
      expect(html).toContain(singleTenantFixture.tenant.name)
      expect(html).toContain('kopitokodjawa.com')
      expect(html).not.toContain('Aktif')
      expect(html).toContain('RUANG KERJA')
      expect(html).toContain('ETALASE')
      expect(html).toContain('Ringkasan')
      expect(html).toContain('Pesanan')
      expect(html).toContain('Produk')
      expect(html).toContain('Pelanggan')
      expect(html).toContain('Editor Etalase')
      expect(html).toContain('Kampanye')
      expect(html).toContain('Diskon')
      expect(html).toContain('Pengaturan')
      expect(html).toContain('Bantuan &amp; Dokumentasi')
      expect(html).toContain('href="/help"')
      expect(html).toContain('href="#main-content"')
      expect(html).toContain('Langsung ke konten utama')
      expect(html).toContain('id="main-content"')
      expect(html).toContain('id="custom-view-content"')
      expect(html).toContain('Custom Tenant Dashboard View')
    })

    it('renders NavMain with flat URLs, Soon badges, zero numeric badge on Products, and locale-aware Help & Docs', () => {
      currentPathname = '/dashboard/editor'

      const idHtml = renderToStaticMarkup(
        React.createElement(
          SidebarProvider,
          null,
          React.createElement(NavMain, {
            helpHref: '/help',
            labels: createTestDashboardSidebarLabels('id').navMain,
          }),
        ),
      )

      expect(idHtml).toContain('href="/dashboard"')
      expect(idHtml).toContain('href="/dashboard/orders"')
      expect(idHtml).toContain('href="/dashboard/products"')
      expect(idHtml).toContain('href="/dashboard/customers"')
      expect(idHtml).toContain('href="/dashboard/editor"')
      expect(idHtml).toContain('href="/dashboard/campaigns"')
      expect(idHtml).toContain('href="/dashboard/discounts"')
      expect(idHtml).toContain('href="/dashboard/settings"')
      expect(idHtml).toContain('href="/help"')
      expect(idHtml).toContain('target="_blank"')
      expect(idHtml).toContain('rel="noopener noreferrer"')
      expect(idHtml).toContain('membuka di tab baru')
      expect(idHtml).toContain('Segera')
      expect(idHtml).not.toContain('/dashboard/[tenantSlug]')

      const enHtml = renderToStaticMarkup(
        React.createElement(
          SidebarProvider,
          null,
          React.createElement(NavMain, {
            helpHref: '/en/help',
            labels: createTestDashboardSidebarLabels('en').navMain,
          }),
        ),
      )
      expect(enHtml).toContain('WORKSPACE')
      expect(enHtml).toContain('STOREFRONT')
      expect(enHtml).toContain('href="/en/help"')
      expect(enHtml).toContain('opens in a new tab')
      expect(enHtml).toContain('Soon')
    })

    it('renders tenant header displaying active store identity without multi-tenant scaffolding', () => {
      const html = renderToStaticMarkup(
        React.createElement(
          SidebarProvider,
          null,
          React.createElement(TenantSwitcher, {
            currentTenant: multiTenantFixture1.tenant,
            labels: createTestDashboardSidebarLabels('id').tenantSwitcher,
          }),
        ),
      )

      expect(html).toContain(multiTenantFixture1.tenant.name)
      expect(html).toContain('batiksemar.id')
      expect(html).not.toContain('Aktif')
      expect(html).not.toContain('Buat Toko Baru')
      expect(html).not.toContain('data-[state=open]')
      expect(html).not.toContain(multiTenantFixture2.tenant.name)
    })

    it('renders DashboardSidebar accepting only active tenant context and user', () => {
      const html = renderToStaticMarkup(
        React.createElement(
          SidebarProvider,
          null,
          React.createElement(DashboardSidebar, {
            currentTenant: multiTenantFixture1.tenant,
            labels: createTestDashboardSidebarLabels('id'),
            user: {
              name: 'Test Merchant',
              email: 'merchant@growfin.test',
            },
          }),
        ),
      )

      expect(html).toContain(multiTenantFixture1.tenant.name)
      expect(html).toContain('href="/dashboard"')
      expect(html).toContain('Test Merchant')
      expect(html).not.toContain(multiTenantFixture2.tenant.name)
    })
  })
  describe('dashboard overview preview fallback link', () => {
    it('links draft storefronts to /preview/[slug] instead of retired /demo/[slug]', () => {
      const markup = renderToStaticMarkup(
        React.createElement(
          NuqsTestingAdapter,
          null,
          React.createElement(DashboardOverview, {
            baseDomain: 'meracikweb.id',
            tenant: {
              id: 'tenant-draft-1',
              name: 'Kopi Senja',
              slug: 'kopi-senja',
              status: 'draft',
            },
          }),
        ),
      )

      expect(markup).toContain('href="/preview/kopi-senja"')
      expect(markup).not.toContain('/demo/kopi-senja')
    })

    it('links published storefronts to https://[slug].[baseDomain]', () => {
      const markup = renderToStaticMarkup(
        React.createElement(
          NuqsTestingAdapter,
          null,
          React.createElement(DashboardOverview, {
            baseDomain: 'meracikweb.id',
            tenant: {
              id: 'tenant-live-1',
              name: 'Kopi Senja',
              slug: 'kopi-senja',
              status: 'published',
            },
          }),
        ),
      )

      expect(markup).toContain('href="https://kopi-senja.meracikweb.id"')
    })

    it('renders WhatsApp readiness warning alert linking to /dashboard/settings?tab=general when phone is missing or invalid', () => {
      const markup = renderToStaticMarkup(
        React.createElement(
          NuqsTestingAdapter,
          null,
          React.createElement(DashboardOverview, {
            baseDomain: 'meracikweb.id',
            locale: 'en',
            tenant: {
              id: 'tenant-missing-wa',
              name: 'Kopi Senja',
              phone: null,
              slug: 'kopi-senja',
              status: 'published',
            },
          }),
        ),
      )

      expect(markup).toContain('WhatsApp mobile number missing or invalid')
      expect(markup).toContain('href="/dashboard/settings?tab=general"')
    })
  })

  describe('comingSoonWorkspace routes (/orders, /customers, /campaigns, /discounts)', () => {
    it('renders the consolidated Coming Soon workspace in Indonesian (id) across all 4 routes with zero DB queries, fake rows, or feature-specific copy', async () => {
      for (const routePage of [OrdersPage, CustomersPage, CampaignsPage, DiscountsPage]) {
        const element = await routePage()
        const html = renderToStaticMarkup(element)

        expect(html).toContain('Beranda')
        expect(html).toContain('Segera Hadir')
        expect(html).toContain('Fitur ini akan segera hadir')
        expect(html).toContain(
          'Fitur ini sedang dipersiapkan untuk versi berikutnya. Gunakan katalog produk dan pemesanan WhatsApp untuk operasional harian.',
        )
        expect(html).toContain('Kembali ke Ringkasan')
        expect(html).toContain('href="/dashboard"')
        expect(html).toContain('<h1')
        expect(html).not.toContain('<table')
        expect(html).not.toContain('<form')
        expect(html).not.toContain('<input')
        expect(html).not.toMatch(/\sdisabled[=>\s]/)
        expect(html).not.toContain('aria-disabled="true"')
        expect(html).not.toContain('space-y-')
        expect(html).not.toContain('dark:')
      }
    })

    it('renders the consolidated Coming Soon workspace in English (en) across all 4 routes matching the design', async () => {
      const mockedGetLocale = vi.mocked(getLocale)

      for (const routePage of [OrdersPage, CustomersPage, CampaignsPage, DiscountsPage]) {
        mockedGetLocale.mockResolvedValueOnce('en')
        const html = renderToStaticMarkup(await routePage())

        expect(html).toContain('Home')
        expect(html).toContain('Coming Soon')
        expect(html).toContain('This feature is coming soon')
        expect(html).toContain(
          'This workspace is planned for an upcoming release. Use your product catalog and WhatsApp ordering for daily operations.',
        )
        expect(html).toContain('Back to Overview')
        expect(html).toContain('href="/dashboard"')
      }
    })

    it('persists NEXT_LOCALE cookie switching (id <-> en) across soft navigation even when getLocale returns id', async () => {
      const mockedGetLocale = vi.mocked(getLocale)
      mockedGetLocale.mockResolvedValue('id')

      // Switch cookie to English while getLocale() remains stale 'id'
      mockCookieStore.get.mockImplementation((name: string) =>
        name === 'NEXT_LOCALE' ? { name, value: 'en' } : undefined,
      )
      vi.spyOn(auth, 'getSession')
        .mockResolvedValueOnce(
          createMerchantSession({
            name: 'Sari',
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )
        .mockResolvedValueOnce(
          createMerchantSession({
            name: 'Sari',
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

      const enLayoutHtml = renderToStaticMarkup(
        await DashboardLayout({ children: React.createElement('div', null, 'Child') }),
      )
      expect(enLayoutHtml).toContain('WORKSPACE')
      expect(enLayoutHtml).toContain('Skip to main content')

      const enOverviewHtml = renderToStaticMarkup(
        React.createElement(NuqsTestingAdapter, null, await DashboardPage()),
      )
      expect(enOverviewHtml).toContain('Hello, Sari!')
      expect(enOverviewHtml).toContain('Storefront Views')

      const enOrdersHtml = renderToStaticMarkup(await OrdersPage())
      expect(enOrdersHtml).toContain('This feature is coming soon')
      expect(enOrdersHtml).toContain('Back to Overview')

      // Switch cookie back to Indonesian
      mockCookieStore.get.mockImplementation((name: string) =>
        name === 'NEXT_LOCALE' ? { name, value: 'id' } : undefined,
      )
      vi.spyOn(auth, 'getSession')
        .mockResolvedValueOnce(
          createMerchantSession({
            name: 'Sari',
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )
        .mockResolvedValueOnce(
          createMerchantSession({
            name: 'Sari',
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

      const idLayoutHtml = renderToStaticMarkup(
        await DashboardLayout({ children: React.createElement('div', null, 'Child') }),
      )
      expect(idLayoutHtml).toContain('RUANG KERJA')
      expect(idLayoutHtml).toContain('Langsung ke konten utama')

      const idOverviewHtml = renderToStaticMarkup(
        React.createElement(NuqsTestingAdapter, null, await DashboardPage()),
      )
      expect(idOverviewHtml).toContain('Halo, Sari!')
      expect(idOverviewHtml).toContain('Tayangan Etalase')

      const idOrdersHtml = renderToStaticMarkup(await OrdersPage())
      expect(idOrdersHtml).toContain('Fitur ini akan segera hadir')
      expect(idOrdersHtml).toContain('Kembali ke Ringkasan')
    })

    it('omits NextIntlClientProvider on (workspace)/layout.tsx and dashboard/page.tsx so messages={null} stays unserialized', async () => {
      function WorkspaceMessagesProbe() {
        useMessages()
        return React.createElement('span', null, 'messages-present')
      }

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          name: 'Sari',
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleUserId,
        }),
      )

      const layoutElement = await DashboardLayout({
        children: React.createElement(WorkspaceMessagesProbe),
      })
      expect(() =>
        renderToStaticMarkup(
          React.createElement(
            IntlProvider,
            { locale: 'en', messages: null, timeZone: 'Asia/Jakarta' },
            layoutElement,
          ),
        ),
      ).toThrow('No messages found')
    })
  })
})
