import type * as NextNavigationModule from 'next/navigation'

import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'

import { inArray } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import PreviewPage, { generateMetadata } from '@/app/(storefront)/preview/[tenantSlug]/page'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { DashboardOverview } from '@/features/dashboard'
import { StorefrontPreviewClient } from '@/features/storefront'
import { auth } from '@/lib/auth/server'
import proxy from '@/proxy'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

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

describe('Isolated Storefront Preview Route (/preview/[tenantSlug])', () => {
  const fixtures: TestTenantFixture[] = []
  const createdUserIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockReturnValue(undefined)
  })

  afterAll(async () => {
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
    }
  })

  it('sets CSP frame-ancestors, X-Robots-Tag noindex, and bypasses next-intl on /preview/[tenantSlug]', async () => {
    const request = new NextRequest('http://localhost:3000/preview/kopi-artisan')
    const response = await proxy(request)
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
    expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
    expect(response.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self'")
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
  })

  describe('generateMetadata ownership and non-leaky fallback', () => {
    it('generates Preview title and noindex metadata for the matching tenant owner', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Metadata Test Store',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerId,
        }),
      )

      const metadata = await generateMetadata({
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })

      expect(metadata.title).toBe('Preview: Metadata Test Store')
      expect(metadata.robots).toEqual({
        follow: false,
        index: false,
      })
    })

    it('returns non-leaky Storefront Not Found (noindex, nofollow) for unauthenticated callers even when the slug exists', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Secret Draft Store',
        status: 'draft',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const metadata = await generateMetadata({
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })

      expect(metadata).toEqual({
        robots: { follow: false, index: false },
        title: 'Storefront Not Found',
      })
    })

    it('returns non-leaky Storefront Not Found (noindex, nofollow) for an authenticated user without a tenant', async () => {
      const ownerId = crypto.randomUUID()
      const tenantlessUserId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Draft Store Without Access',
        status: 'draft',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: tenantlessUserId,
        }),
      )

      const metadata = await generateMetadata({
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })

      expect(metadata).toEqual({
        robots: { follow: false, index: false },
        title: 'Storefront Not Found',
      })
    })

    it('returns non-leaky Storefront Not Found (noindex, nofollow) for an authenticated user owning a different tenant', async () => {
      const ownerAId = crypto.randomUUID()
      const ownerBId = crypto.randomUUID()
      createdUserIds.push(ownerAId, ownerBId)
      const tenantA = await createTestTenant({
        name: 'Target Draft Store A',
        status: 'draft',
        userId: ownerAId,
      })
      const tenantB = await createTestTenant({
        name: 'Other Merchant Store B',
        status: 'draft',
        userId: ownerBId,
      })
      fixtures.push(tenantA, tenantB)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: tenantB.tenantId,
          userId: ownerBId,
        }),
      )

      const metadata = await generateMetadata({
        params: Promise.resolve({ tenantSlug: tenantA.slug }),
      })

      expect(metadata).toEqual({
        robots: { follow: false, index: false },
        title: 'Storefront Not Found',
      })
    })

    it('returns non-leaky Storefront Not Found (noindex, nofollow) when authenticated owner requests a non-existent slug', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Owner Store',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerId,
        }),
      )

      const metadata = await generateMetadata({
        params: Promise.resolve({ tenantSlug: 'non-existent-tenant-999' }),
      })

      expect(metadata).toEqual({
        robots: { follow: false, index: false },
        title: 'Storefront Not Found',
      })
    })
  })

  describe('preview page owner authentication and draft rendering', () => {
    it('renders draft storefront layout, sections, islands, and watermark for matching owner', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const draftTheme: StorefrontTheme = {
        fontFamily: 'font-sans',
        layoutId: 'modern',
        themeColor: '#3b82f6',
      }
      const draftSections: StorefrontSection[] = [
        {
          id: 'sec-hero-draft',
          type: 'hero',
          isVisible: true,
          sortOrder: 1,
          content: {
            subtitle: 'Work In Progress For Merchant',
            title: 'Draft Exclusive Preview Headline',
          },
        },
      ]

      const fixture = await createTestTenant({
        name: 'Draft Preview Active Store',
        draftSections,
        draftTheme,
        status: 'draft',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerId,
        }),
      )

      const element = await PreviewPage({
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })
      const markup = renderToStaticMarkup(element)

      expect(markup).toContain('Draft Exclusive Preview Headline')
      expect(markup).toContain('Work In Progress For Merchant')
      expect(markup).toContain('Watermark MeracikWeb')
      expect(markup).toContain('Buat Web Gratis')
      expect(markup).not.toContain('Dashboard')
      expect(markup).not.toContain('nav-sidebar')
    })

    it('delegates directly to canonical StorefrontPreviewClient without route duplication', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Preview Direct Delegation Store',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerId,
        }),
      )

      const element = await PreviewPage({
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })

      expect(element.type).toBe(StorefrontPreviewClient)
      expect(element.props.tenant.slug).toBe(fixture.slug)
      expect(element.props.config).toBeDefined()
    })

    it('redirects unauthenticated callers to /login even for an existing draft slug', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Protected Draft Store',
        status: 'draft',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(
        PreviewPage({
          params: Promise.resolve({ tenantSlug: fixture.slug }),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')
      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects authenticated users without a tenant to /onboarding', async () => {
      const ownerId = crypto.randomUUID()
      const tenantlessUserId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Protected Draft Store Onboarding Check',
        status: 'draft',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: tenantlessUserId,
        }),
      )

      await expect(
        PreviewPage({
          params: Promise.resolve({ tenantSlug: fixture.slug }),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')
      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('throws notFound when an authenticated user owns a different tenant', async () => {
      const ownerAId = crypto.randomUUID()
      const ownerBId = crypto.randomUUID()
      createdUserIds.push(ownerAId, ownerBId)
      const tenantA = await createTestTenant({
        name: 'Tenant A Draft',
        status: 'draft',
        userId: ownerAId,
      })
      const tenantB = await createTestTenant({
        name: 'Tenant B Draft',
        status: 'draft',
        userId: ownerBId,
      })
      fixtures.push(tenantA, tenantB)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: tenantB.tenantId,
          userId: ownerBId,
        }),
      )

      await expect(
        PreviewPage({
          params: Promise.resolve({ tenantSlug: tenantA.slug }),
        }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
      expect(notFound).toHaveBeenCalled()
    })

    it('throws notFound when authenticated owner requests a non-existent slug', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)
      const fixture = await createTestTenant({
        name: 'Owner With Wrong Slug',
        userId: ownerId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerId,
        }),
      )

      await expect(
        PreviewPage({
          params: Promise.resolve({ tenantSlug: 'does-not-exist-slug' }),
        }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
      expect(notFound).toHaveBeenCalled()
    })
  })

  describe('dashboard overview preview fallback link', () => {
    it('links draft storefronts to /preview/[slug] instead of retired /demo/[slug]', () => {
      const markup = renderToStaticMarkup(
        React.createElement(DashboardOverview, {
          baseDomain: 'meracikweb.id',
          tenant: {
            id: 'tenant-draft-1',
            name: 'Kopi Senja',
            slug: 'kopi-senja',
            status: 'draft',
          },
        }),
      )

      expect(markup).toContain('href="/preview/kopi-senja"')
      expect(markup).not.toContain('/demo/kopi-senja')
    })

    it('links published storefronts to https://[slug].[baseDomain]', () => {
      const markup = renderToStaticMarkup(
        React.createElement(DashboardOverview, {
          baseDomain: 'meracikweb.id',
          tenant: {
            id: 'tenant-live-1',
            name: 'Kopi Senja',
            slug: 'kopi-senja',
            status: 'published',
          },
        }),
      )

      expect(markup).toContain('href="https://kopi-senja.meracikweb.id"')
    })
  })
})
