import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { inArray } from 'drizzle-orm'
import { NextIntlClientProvider } from 'next-intl'
import { notFound, redirect } from 'next/navigation'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import OnboardingPage from '@/app/(auth)/onboarding/page'
import OnboardingPreviewPage from '@/app/(auth)/onboarding/preview/page'
import OnboardingPublishPage from '@/app/(auth)/onboarding/publish/page'
import RegisterPage from '@/app/(auth)/register/page'
import DashboardPage from '@/app/(dashboard)/(workspace)/dashboard/page'
import TenantProductsPage from '@/app/(dashboard)/(workspace)/dashboard/products/page'
import TenantSettingsPage from '@/app/(dashboard)/(workspace)/dashboard/settings/page'
import DashboardLayout from '@/app/(dashboard)/(workspace)/layout'
import StorefrontEditorPage from '@/app/(dashboard)/dashboard/editor/page'
import { POST as storageDeleteRoute } from '@/app/api/storage/delete/route'
import { POST as storageUploadRoute } from '@/app/api/storage/upload/route'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import {
  archiveProductCategoryAction,
  archiveProductsAction,
  createProductAction,
  createProductCategoryAction,
  updateProductAction,
  updateProductCategoryAction,
} from '@/features/catalog/server'
import {
  DashboardGuard,
  getTenantBySlug,
  updateTenantSettingsAction,
} from '@/features/dashboard/server'
import { auth } from '@/lib/auth/server'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'id'),
  setRequestLocale: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => ''),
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

describe('Route Protection & Authorization Seam', () => {
  const mockCategoryId = 'cat-test-123'
  const mockProductId = 'prod-test-123'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('server Actions Authorization Seam', () => {
    describe('unauthenticated requests (null session)', () => {
      beforeEach(() => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())
      })

      it('rejects updateTenantSettingsAction with Unauthorized error', async () => {
        const result = await updateTenantSettingsAction({ address: 'Jl. Test' })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects createProductCategoryAction with Unauthorized error', async () => {
        const result = await createProductCategoryAction({ name: 'Kategori Test' })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects updateProductCategoryAction with Unauthorized error', async () => {
        const result = await updateProductCategoryAction({
          name: 'Kategori Baru',
          categoryId: mockCategoryId,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects archiveProductCategoryAction with Unauthorized error', async () => {
        const result = await archiveProductCategoryAction({ categoryId: mockCategoryId })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects createProductAction with Unauthorized error', async () => {
        const result = await createProductAction({
          name: 'Produk Test',
          basePrice: 10000,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects updateProductAction with Unauthorized error', async () => {
        const result = await updateProductAction({
          name: 'Produk Edit',
          productId: mockProductId,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects archiveProductsAction with Unauthorized error', async () => {
        const result = await archiveProductsAction({ productIds: [mockProductId] })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })
    })

    describe('requests with missing session user or user id', () => {
      beforeEach(() => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValue(
          createMerchantSession({
            name: 'Missing User',
            email: 'missing@example.com',
            emailVerified: false,
            userId: '',
          }),
        )
      })

      it('rejects updateTenantSettingsAction when user id is empty', async () => {
        const result = await updateTenantSettingsAction({ address: 'Jl. Test' })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects createProductCategoryAction when user id is empty', async () => {
        const result = await createProductCategoryAction({ name: 'Kategori Test' })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects updateProductCategoryAction when user id is empty', async () => {
        const result = await updateProductCategoryAction({
          name: 'Kategori Baru',
          categoryId: mockCategoryId,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects archiveProductCategoryAction when user id is empty', async () => {
        const result = await archiveProductCategoryAction({ categoryId: mockCategoryId })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects createProductAction when user id is empty', async () => {
        const result = await createProductAction({
          name: 'Produk Test',
          basePrice: 10000,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects updateProductAction when user id is empty', async () => {
        const result = await updateProductAction({
          name: 'Produk Edit',
          productId: mockProductId,
        })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })

      it('rejects archiveProductsAction when user id is empty', async () => {
        const result = await archiveProductsAction({ productIds: [mockProductId] })
        expect(result).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
      })
    })
  })

  describe('remaining Protected Route Handlers', () => {
    describe('POST /api/storage/upload', () => {
      it('returns 401 Unauthorized for unauthenticated requests', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

        const req = new NextRequest('http://localhost:3000/api/storage/upload', {
          method: 'POST',
        })
        const res = await storageUploadRoute(req)

        expect(res.status).toBe(401)
        const data = await res.json()
        expect(data).toEqual({ error: 'Unauthorized' })
      })

      it('returns 401 Unauthorized when session user is missing', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ user: null }),
        )
        const req = new NextRequest('http://localhost:3000/api/storage/upload', {
          method: 'POST',
        })
        const res = await storageUploadRoute(req)

        expect(res.status).toBe(401)
        const data = await res.json()
        expect(data).toEqual({ error: 'Unauthorized' })
      })
    })

    describe('POST /api/storage/delete', () => {
      it('returns 401 Unauthorized for unauthenticated requests', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

        const req = new NextRequest('http://localhost:3000/api/storage/delete', {
          body: JSON.stringify({ key: 'test.jpg' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const res = await storageDeleteRoute(req)

        expect(res.status).toBe(401)
        const data = await res.json()
        expect(data).toEqual({ error: 'Unauthorized' })
      })

      it('returns 401 Unauthorized when session user is missing', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ user: null }),
        )
        const req = new NextRequest('http://localhost:3000/api/storage/delete', {
          body: JSON.stringify({ key: 'test.jpg' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const res = await storageDeleteRoute(req)

        expect(res.status).toBe(401)
        const data = await res.json()
        expect(data).toEqual({ error: 'Unauthorized' })
      })
    })
  })
  describe('getTenantBySlug Query Seam', () => {
    const userId1 = crypto.randomUUID()
    const userId2 = crypto.randomUUID()
    let fixtureUser1: TestTenantFixture
    let fixtureUser2: TestTenantFixture

    beforeAll(async () => {
      await db
        .insert(user)
        .values([
          {
            id: userId1,
            name: 'Merchant One',
            email: `merchant-one-${Date.now()}@example.com`,
            emailVerified: true,
          },
          {
            id: userId2,
            name: 'Merchant Two',
            email: `merchant-two-${Date.now()}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      fixtureUser1 = await createTestTenant({
        slug: `tenant-one-${Date.now()}`,
        userId: userId1,
      })

      fixtureUser2 = await createTestTenant({
        slug: `tenant-two-${Date.now()}`,
        userId: userId2,
      })
    })

    afterAll(async () => {
      await fixtureUser1?.cleanup()
      await fixtureUser2?.cleanup()
      await db.delete(user).where(inArray(user.id, [userId1, userId2]))
    })

    it('returns the tenant when matching both slug and userId', async () => {
      const result = await getTenantBySlug(fixtureUser1.slug, userId1)
      expect(result).not.toBeNull()
      expect(result?.id).toBe(fixtureUser1.tenantId)
      expect(result?.slug).toBe(fixtureUser1.slug)
      expect(result?.userId).toBe(userId1)
    })

    it('returns null when slug exists but belongs to a different user', async () => {
      const result = await getTenantBySlug(fixtureUser1.slug, userId2)
      expect(result).toBeNull()
    })

    it('returns null when slug does not exist', async () => {
      const result = await getTenantBySlug('non-existent-slug-xyz', userId1)
      expect(result).toBeNull()
    })
  })
  describe('path-scoped dashboard route layout guard seam', () => {
    const ownerUserId = crypto.randomUUID()
    const otherUserId = crypto.randomUUID()
    let ownerFixture: TestTenantFixture

    beforeAll(async () => {
      await db
        .insert(user)
        .values([
          {
            id: ownerUserId,
            name: 'Owner Merchant',
            email: `owner-merchant-${Date.now()}@example.com`,
            emailVerified: true,
          },
          {
            id: otherUserId,
            name: 'Other Merchant',
            email: `other-merchant-${Date.now()}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      ownerFixture = await createTestTenant({
        slug: `owner-store-${Date.now()}`,
        userId: ownerUserId,
      })
    })

    afterAll(async () => {
      await ownerFixture?.cleanup()
      await db.delete(user).where(inArray(user.id, [ownerUserId, otherUserId]))
    })

    it('redirects unauthenticated caller to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Child Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects caller with missing session user id to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          userId: '',
        }),
      )

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Child Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects caller accessing unowned or zero tenant to /onboarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          userId: otherUserId,
        }),
      )

      await expect(
        DashboardLayout({
          children: React.createElement('div', null, 'Child Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('renders layout shell wrapping children for authorized merchant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: ownerFixture.tenantId,
          userId: ownerUserId,
        }),
      )

      const element = await DashboardLayout({
        children: React.createElement('div', { id: 'dashboard-child' }, 'Welcome Merchant Store'),
      })

      expect(element).toBeDefined()
      const html = renderToStaticMarkup(element)
      expect(html).toContain('Welcome Merchant Store')
      expect(html).toContain('id="dashboard-child"')
      expect(html).toContain('href="#main-content"')
      expect(html).toContain('Langsung ke konten utama')
      expect(html).toContain('id="main-content"')
      expect(html).toContain('data-slot="sidebar"')
    })

    it('protects /dashboard/editor with DashboardGuard and renders full viewport without sidebar chrome', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(
        DashboardGuard({
          children: React.createElement('div', null, 'Editor Child'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')

      vi.spyOn(auth.api, 'getSession')
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: ownerFixture.tenantId,
            userId: ownerUserId,
          }),
        )
        .mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: ownerFixture.tenantId,
            userId: ownerUserId,
          }),
        )

      const guarded = await DashboardGuard({
        children: await StorefrontEditorPage(),
      })
      const html = renderToStaticMarkup(guarded)
      expect(html).toContain('h-dvh')
      expect(html).toContain(ownerFixture.slug)
      expect(html).not.toContain('data-slot="sidebar"')
    })
  })

  describe('root dashboard route overview and redirect seam', () => {
    const singleTenantUserId = crypto.randomUUID()
    const multiTenantUserId = crypto.randomUUID()
    const zeroTenantUserId = crypto.randomUUID()
    let singleTenantFixture: TestTenantFixture
    let multiTenantFixtureA: TestTenantFixture
    let multiTenantFixtureB: TestTenantFixture

    beforeAll(async () => {
      const now = Date.now()
      await db
        .insert(user)
        .values([
          {
            id: singleTenantUserId,
            name: 'Single Store Merchant',
            email: `single-merchant-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: multiTenantUserId,
            name: 'Multi Store Merchant',
            email: `multi-merchant-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: zeroTenantUserId,
            name: 'Zero Store Merchant',
            email: `zero-merchant-${now}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      singleTenantFixture = await createTestTenant({
        slug: `single-store-${now}`,
        userId: singleTenantUserId,
      })

      multiTenantFixtureA = await createTestTenant({
        slug: `multi-store-a-${now}`,
        userId: multiTenantUserId,
      })

      multiTenantFixtureB = await createTestTenant({
        slug: `multi-store-b-${now}`,
        userId: multiTenantUserId,
      })
    })

    afterAll(async () => {
      await singleTenantFixture?.cleanup()
      await multiTenantFixtureA?.cleanup()
      await multiTenantFixtureB?.cleanup()
      await db
        .delete(user)
        .where(inArray(user.id, [singleTenantUserId, multiTenantUserId, zeroTenantUserId]))
    })

    it('redirects unauthenticated caller to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects caller with missing session user id to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          userId: '',
        }),
      )

      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('renders store overview without redirecting to slug for single-tenant merchant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: singleTenantFixture.tenantId,
          userId: singleTenantUserId,
        }),
      )

      const element = await DashboardPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
      expect(html).toContain(singleTenantFixture.slug)
      expect(html).toContain('href="/dashboard/products"')
      expect(html).toContain('href="/dashboard/settings"')
      expect(html).toContain('href="/dashboard/editor"')
    })

    it('renders active store overview for multi-tenant merchant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: multiTenantFixtureA.tenantId,
          userId: multiTenantUserId,
        }),
      )

      const element = await DashboardPage()
      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
      expect(html).toContain(multiTenantFixtureA.slug)
      expect(html).toContain('href="/dashboard/products"')
      expect(html).toContain('href="/dashboard/settings"')
      expect(html).toContain('href="/dashboard/editor"')
    })

    it('redirects zero-tenant merchant to /onboarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          userId: zeroTenantUserId,
        }),
      )

      await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects signed-in Tenant owners visiting /onboarding or /register straight to /dashboard even when activeOrganizationId is null', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: singleTenantUserId,
        }),
      )

      await expect(
        OnboardingPage({ searchParams: Promise.resolve({ plan: 'pro_basic' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: singleTenantUserId,
        }),
      )

      await expect(
        RegisterPage({ searchParams: Promise.resolve({ plan: 'pro_basic' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')
    })

    it('redirects zero-tenant signed-in user visiting /register?plan=pro_advanced to /onboarding?plan=pro_advanced', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: zeroTenantUserId,
        }),
      )

      await expect(
        RegisterPage({ searchParams: Promise.resolve({ plan: 'pro_advanced' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding?plan=pro_advanced')
      expect(redirect).toHaveBeenCalledWith('/onboarding?plan=pro_advanced')
    })
  })

  describe('path-scoped tenant overview, settings, and products routes seam', () => {
    const singleUserId = crypto.randomUUID()
    const multiUserId = crypto.randomUUID()
    const unownedUserId = crypto.randomUUID()
    let singleTenantFixture: TestTenantFixture
    let multiTenantFixture1: TestTenantFixture
    let multiTenantFixture2: TestTenantFixture

    beforeAll(async () => {
      await db
        .insert(user)
        .values([
          {
            id: singleUserId,
            name: 'Single Owner',
            email: `single-owner-${Date.now()}@example.com`,
            emailVerified: true,
          },
          {
            id: multiUserId,
            name: 'Multi Owner',
            email: `multi-owner-${Date.now()}@example.com`,
            emailVerified: true,
          },
          {
            id: unownedUserId,
            name: 'Unowned Merchant',
            email: `unowned-merchant-${Date.now()}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      singleTenantFixture = await createTestTenant({
        city: 'Bandung',
        phone: '081234567890',
        slug: `store-single-${Date.now()}`,
        userId: singleUserId,
      })

      multiTenantFixture1 = await createTestTenant({
        slug: `store-multi-1-${Date.now()}`,
        userId: multiUserId,
      })

      multiTenantFixture2 = await createTestTenant({
        slug: `store-multi-2-${Date.now()}`,
        userId: multiUserId,
      })

      await db.insert(analyticsEvents).values([
        {
          acquisition: { source: 'instagram' },
          createdAt: new Date(),
          event: 'page_view',
          organizationId: singleTenantFixture.tenantId,
          visitorHash: 'hash-visitor-test-1',
        },
        {
          acquisition: { source: 'instagram' },
          createdAt: new Date(),
          event: 'checkout_start',
          organizationId: singleTenantFixture.tenantId,
          visitorHash: 'hash-visitor-test-1',
        },
        {
          acquisition: { source: 'instagram' },
          createdAt: new Date(),
          event: 'checkout_complete',
          organizationId: singleTenantFixture.tenantId,
          visitorHash: 'hash-visitor-test-1',
        },
      ])

      const [cat] = await db
        .insert(categories)
        .values({
          name: 'Kopi Susu Spesial',
          organizationId: singleTenantFixture.tenantId,
          slug: 'kopi-susu-spesial',
        })
        .returning()
      await db.insert(products).values({
        name: 'Kopi Susu Gula Aren Enak',
        basePrice: 22000,
        categoryId: cat.id,
        organizationId: singleTenantFixture.tenantId,
        sortOrder: 0,
      })
    })

    afterAll(async () => {
      await singleTenantFixture?.cleanup()
      await multiTenantFixture1?.cleanup()
      await multiTenantFixture2?.cleanup()
      await db.delete(user).where(inArray(user.id, [singleUserId, multiUserId, unownedUserId]))
    })

    describe('tenant overview page (/dashboard)', () => {
      it('redirects unauthenticated caller to /login', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

        await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/login')
        expect(redirect).toHaveBeenCalledWith('/login')
      })

      it('redirects caller with no store to /onboarding', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            userId: unownedUserId,
          }),
        )

        await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
        expect(redirect).toHaveBeenCalledWith('/onboarding')
      })

      it('renders tenant overview with analytics metrics and quick store links', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

        const element = await DashboardPage()
        expect(element).toBeDefined()
        expect(redirect).not.toHaveBeenCalled()

        const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
        expect(html).toContain(singleTenantFixture.tenant.name)
        expect(html).toContain(singleTenantFixture.slug)
        expect(html).toContain('Bandung')
        expect(html).toContain('081234567890')
        expect(html).toContain('Media Sosial')
        expect(html).toContain('href="/dashboard/products"')
        expect(html).toContain('href="/dashboard/settings"')
        expect(html).toContain('href="/dashboard/editor"')
      })
    })

    describe('tenant settings page (/dashboard/settings)', () => {
      it('redirects unauthenticated caller to /login', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

        await expect(TenantSettingsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
        expect(redirect).toHaveBeenCalledWith('/login')
      })

      it('redirects caller with no store to /onboarding', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            userId: unownedUserId,
          }),
        )

        await expect(TenantSettingsPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
        expect(redirect).toHaveBeenCalledWith('/onboarding')
      })

      it('loads settings for active tenant', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

        const element = await TenantSettingsPage()
        expect(element).toBeDefined()
        expect(redirect).not.toHaveBeenCalled()

        const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
        expect(html).toContain(`Pengaturan Bisnis: ${singleTenantFixture.tenant.name}`)
        expect(html).toContain('Bandung')
        expect(html).toContain('+62')
        expect(html).toContain('81234567890')
        expect(html).not.toContain('?tenant=')
      })
    })

    describe('tenant products page (/dashboard/products)', () => {
      it('redirects unauthenticated caller to /login', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

        await expect(TenantProductsPage()).rejects.toThrow('NEXT_REDIRECT:/login')
        expect(redirect).toHaveBeenCalledWith('/login')
      })

      it('redirects caller with no store to /onboarding', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            userId: unownedUserId,
          }),
        )

        await expect(TenantProductsPage()).rejects.toThrow('NEXT_REDIRECT:/onboarding')
        expect(redirect).toHaveBeenCalledWith('/onboarding')
      })

      it('loads categories and products for active tenant', async () => {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: singleTenantFixture.tenantId,
            userId: singleUserId,
          }),
        )

        const element = await TenantProductsPage()
        expect(element).toBeDefined()
        expect(redirect).not.toHaveBeenCalled()

        const html = renderToStaticMarkup(React.createElement(NuqsTestingAdapter, null, element))
        expect(html).toContain('Produk')
        expect(html).toContain('Total Produk')
        expect(html).toContain('Kopi Susu Spesial')
        expect(html).toContain('Kopi Susu Gula Aren Enak')
        expect(html).not.toContain('?tenant=')
      })
    })
  })

  describe('onboarding draft preview route (/onboarding/preview) seam', () => {
    const draftOwnerId = crypto.randomUUID()
    const paidOwnerId = crypto.randomUUID()
    const nonDraftOwnerId = crypto.randomUUID()
    const zeroTenantPreviewUserId = crypto.randomUUID()
    let draftFixture: TestTenantFixture
    let paidFixture: TestTenantFixture
    let nonDraftFixture: TestTenantFixture

    beforeAll(async () => {
      const now = Date.now()
      await db
        .insert(user)
        .values([
          {
            id: draftOwnerId,
            name: 'Draft Owner',
            email: `draft-preview-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: paidOwnerId,
            name: 'Paid Owner',
            email: `paid-preview-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: nonDraftOwnerId,
            name: 'Non-Draft Owner',
            email: `nondraft-preview-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: zeroTenantPreviewUserId,
            name: 'Zero Tenant Preview User',
            email: `zero-preview-${now}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      draftFixture = await createTestTenant({
        name: 'Kopi Draft Preview',
        packageTier: null,
        slug: `kopi-draft-preview-${now}`,
        status: 'draft',
        userId: draftOwnerId,
      })

      paidFixture = await createTestTenant({
        name: 'Kopi Paid Tenant',
        packageTier: 'pro_basic',
        slug: `kopi-paid-preview-${now}`,
        status: 'published',
        userId: paidOwnerId,
      })

      nonDraftFixture = await createTestTenant({
        name: 'Kopi Non Draft',
        packageTier: null,
        slug: `kopi-nondraft-preview-${now}`,
        status: 'published',
        userId: nonDraftOwnerId,
      })
    })

    afterAll(async () => {
      await draftFixture?.cleanup()
      await paidFixture?.cleanup()
      await nonDraftFixture?.cleanup()
      await db
        .delete(user)
        .where(
          inArray(user.id, [draftOwnerId, paidOwnerId, nonDraftOwnerId, zeroTenantPreviewUserId]),
        )
    })

    it('redirects unauthenticated visitors on /onboarding/preview to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(OnboardingPreviewPage({})).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects zero-tenant merchants on /onboarding/preview to /onboarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: zeroTenantPreviewUserId,
        }),
      )

      await expect(OnboardingPreviewPage({})).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects already-paid and non-draft tenants on /onboarding/preview to /dashboard', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: paidFixture.tenantId,
          userId: paidOwnerId,
        }),
      )

      await expect(OnboardingPreviewPage({})).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: nonDraftFixture.tenantId,
          userId: nonDraftOwnerId,
        }),
      )

      await expect(OnboardingPreviewPage({})).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')
    })

    it('renders full-width DraftPreviewStep for draft owner with sandboxed /preview/[slug] iframe and sanitized ?plan= forwarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: draftFixture.tenantId,
          userId: draftOwnerId,
        }),
      )

      const element = await OnboardingPreviewPage({
        searchParams: Promise.resolve({ plan: 'pro_basic' }),
      })
      expect(redirect).not.toHaveBeenCalled()
      expect(notFound).not.toHaveBeenCalled()

      const previewProps: React.ComponentProps<typeof NextIntlClientProvider> = {
        children: element,
        locale: 'id',
        messages: getTestMessagesForLocale('id'),
        timeZone: 'Asia/Jakarta',
      }
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, previewProps))

      expect(html).toContain(`src="/preview/${draftFixture.slug}"`)
      expect(html).toContain('sandbox="allow-scripts allow-same-origin allow-forms"')
      expect(html).toContain('href="/dashboard"')
      expect(html).toContain('href="/dashboard/editor"')
      expect(html).toContain('href="/onboarding/publish?plan=pro_basic"')
      expect(html).toContain(draftFixture.slug)
      expect(html).not.toContain('shell.showcase')

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: draftFixture.tenantId,
          userId: draftOwnerId,
        }),
      )

      const invalidPlanElement = await OnboardingPreviewPage({
        searchParams: Promise.resolve({ plan: 'enterprise' }),
      })
      const invalidPlanProps: React.ComponentProps<typeof NextIntlClientProvider> = {
        children: invalidPlanElement,
        locale: 'id',
        messages: getTestMessagesForLocale('id'),
        timeZone: 'Asia/Jakarta',
      }
      const invalidPlanHtml = renderToStaticMarkup(
        React.createElement(NextIntlClientProvider, invalidPlanProps),
      )
      expect(invalidPlanHtml).toContain('href="/onboarding/publish"')
      expect(invalidPlanHtml).not.toContain('?plan=enterprise')
    })
  })

  describe('onboarding publish route (/onboarding/publish) seam', () => {
    const draftOwnerId = crypto.randomUUID()
    const paidOwnerId = crypto.randomUUID()
    const expiredOwnerId = crypto.randomUUID()
    const zeroTenantPublishUserId = crypto.randomUUID()
    let draftFixture: TestTenantFixture
    let paidFixture: TestTenantFixture
    let expiredFixture: TestTenantFixture

    beforeAll(async () => {
      const now = Date.now()
      await db
        .insert(user)
        .values([
          {
            id: draftOwnerId,
            name: 'Draft Publish Owner',
            email: `draft-publish-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: paidOwnerId,
            name: 'Paid Publish Owner',
            email: `paid-publish-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: expiredOwnerId,
            name: 'Expired Publish Owner',
            email: `expired-publish-owner-${now}@example.com`,
            emailVerified: true,
          },
          {
            id: zeroTenantPublishUserId,
            name: 'Zero Tenant Publish User',
            email: `zero-publish-${now}@example.com`,
            emailVerified: true,
          },
        ])
        .onConflictDoNothing()

      draftFixture = await createTestTenant({
        name: 'Kopi Draft Publish',
        packageTier: null,
        slug: `kopi-draft-publish-${now}`,
        status: 'draft',
        userId: draftOwnerId,
      })

      paidFixture = await createTestTenant({
        name: 'Kopi Paid Publish',
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        slug: `kopi-paid-publish-${now}`,
        status: 'published',
        userId: paidOwnerId,
      })

      expiredFixture = await createTestTenant({
        name: 'Kopi Expired Publish',
        packageTier: 'instan',
        siteActiveUntil: new Date(now - 86_400_000),
        slug: `kopi-expired-publish-${now}`,
        status: 'published',
        userId: expiredOwnerId,
      })
    })

    afterAll(async () => {
      await draftFixture?.cleanup()
      await paidFixture?.cleanup()
      await expiredFixture?.cleanup()
      await db
        .delete(user)
        .where(
          inArray(user.id, [draftOwnerId, paidOwnerId, expiredOwnerId, zeroTenantPublishUserId]),
        )
    })

    it('redirects unauthenticated visitors on /onboarding/publish to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(OnboardingPublishPage({})).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects zero-tenant merchants on /onboarding/publish to /onboarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: zeroTenantPublishUserId,
        }),
      )

      await expect(OnboardingPublishPage({})).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('redirects already-paid active and expired published tenants on /onboarding/publish to /dashboard', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: paidFixture.tenantId,
          userId: paidOwnerId,
        }),
      )

      await expect(OnboardingPublishPage({})).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: expiredFixture.tenantId,
          userId: expiredOwnerId,
        }),
      )

      await expect(OnboardingPublishPage({})).rejects.toThrow('NEXT_REDIRECT:/dashboard')
      expect(redirect).toHaveBeenCalledWith('/dashboard')
    })

    it('renders ChoosePlanStep for draft tenants with sanitized ?plan= forwarding', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: draftFixture.tenantId,
          userId: draftOwnerId,
        }),
      )

      const draftElement = await OnboardingPublishPage({
        searchParams: Promise.resolve({ plan: 'pro_basic' }),
      })
      expect(redirect).not.toHaveBeenCalled()
      expect(notFound).not.toHaveBeenCalled()

      const draftProps: React.ComponentProps<typeof NextIntlClientProvider> = {
        children: draftElement,
        locale: 'id',
        messages: getTestMessagesForLocale('id'),
        timeZone: 'Asia/Jakarta',
      }
      const draftHtml = renderToStaticMarkup(
        React.createElement(NextIntlClientProvider, draftProps),
      )

      expect(draftHtml).toContain('href="/onboarding/preview"')
      expect(draftHtml).toContain('href="/dashboard"')
      expect(draftHtml).toContain(draftFixture.slug)
      expect(draftHtml).toContain('Dipilih · Pro Basic')
      expect(draftHtml).toContain('Pro Basic · Rp')
      expect(draftHtml).not.toContain('shell.showcase')

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: draftFixture.tenantId,
          userId: draftOwnerId,
        }),
      )

      const invalidPlanElement = await OnboardingPublishPage({
        searchParams: Promise.resolve({ plan: 'enterprise' }),
      })
      const invalidPlanProps: React.ComponentProps<typeof NextIntlClientProvider> = {
        children: invalidPlanElement,
        locale: 'id',
        messages: getTestMessagesForLocale('id'),
        timeZone: 'Asia/Jakarta',
      }
      const invalidPlanHtml = renderToStaticMarkup(
        React.createElement(NextIntlClientProvider, invalidPlanProps),
      )

      expect(invalidPlanHtml).toContain(draftFixture.slug)
      expect(invalidPlanHtml).toContain('Dipilih · Pro Advanced')
      expect(invalidPlanHtml).toContain('Pro Advanced · Rp')
    })
  })
})
