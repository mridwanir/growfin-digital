import type * as NextNavigationModule from 'next/navigation'

import type { GeneratedWebsiteData } from '@/features/generator/server'
import type { StorefrontBlock } from '@/features/storefront'

import { and, eq, inArray } from 'drizzle-orm'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import PreviewPage from '@/app/(storefront)/preview/[tenantSlug]/page'
import SitePage, {
  generateMetadata as generateSiteMetadata,
} from '@/app/(storefront)/site/[slug]/page'
import { db } from '@/db'
import { member, organization as tenants, user } from '@/db/schema/auth'
import { products } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { persistGeneratedWebsite } from '@/features/generator/server'
import * as storefrontClientBarrel from '@/features/storefront'
import { pickStorefrontIntentChrome } from '@/features/storefront'
import { AnnouncementBarBlock } from '@/features/storefront/blocks/announcement-bar'
import { HeroBlock } from '@/features/storefront/blocks/hero'
import { OperatingHoursBlock } from '@/features/storefront/blocks/operating-hours'
import * as storefrontServerBarrel from '@/features/storefront/server'
import { getStorefrontChromeLabels, getStorefrontDataBySlug } from '@/features/storefront/server'
import { auth } from '@/lib/auth/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { cleanupTenantRecords } from '../../fixtures/tenant-fixture'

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

const mockWebsiteData: GeneratedWebsiteData = {
  categories: [{ name: 'Espresso Based', sortOrder: 0 }],
  business: {
    name: 'Kopi Senja Nusantara',
    address: 'Jl. Merdeka No. 10',
    category: 'Coffee Shop & Roastery',
    city: 'Bandung',
    googleMapsUrl: 'https://maps.google.com/?cid=storefront-rsc-test',
    heroImageUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb',
    iconEmoji: '☕',
    phone: '081234567890',
    tagline: 'Kopi Terbaik Sejak 2020',
    operatingHours: {
      raw: 'Setiap Hari 08:00 - 22:00',
      schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: '08:00' }],
    },
    theme: {
      fbType: 'DINE_IN',
      layoutId: 'fnb-theme-classic',
      themeColor: '#00b894',
    },
  },
  products: [
    {
      name: 'Kopi Susu Gula Aren',
      basePrice: 22000,
      categoryName: 'Espresso Based',
      description: 'Espresso shot dengan susu segar dan gula aren asli.',
      imageGallery: [],
      originalPrice: 25000,
      sortOrder: 0,
      specifications: [],
      variants: [
        {
          name: 'Ukuran',
          required: false,
          options: [
            { label: 'Regular', priceModifier: 0, sortOrder: 0 },
            { label: 'Large', priceModifier: 5000, sortOrder: 1 },
          ],
        },
      ],
    },
  ],
}

describe('storefront RSC Loader & Page Rendering (Seam 2)', () => {
  const createdTenantIds: string[] = []
  const createdUserIds: string[] = []

  beforeAll(async () => {
    const stale = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.googleMapsUrl, 'https://maps.google.com/?cid=123'))
    for (const row of stale) {
      await cleanupTenantRecords(row.id)
    }
  })

  afterEach(async () => {
    for (const id of createdTenantIds) {
      await cleanupTenantRecords(id)
    }
    createdTenantIds.length = 0
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
      createdUserIds.length = 0
    }
  })

  describe('data Loader Seam', () => {
    it('returns null for non-existent slug in getStorefrontDataBySlug', async () => {
      const data = await getStorefrontDataBySlug('non-existent-tenant-xyz')
      expect(data).toBeNull()
    })

    it('queries tenant, categories, and products with variants by slug', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      const slug = persisted.tenant.slug

      const data = await getStorefrontDataBySlug(slug)
      expect(data).not.toBeNull()
      expect(data?.tenant.name).toBe('Kopi Senja Nusantara')
      expect(data?.categories.length).toBeGreaterThan(0)
      const product = data?.products[0]
      expect(product).toBeDefined()
      expect(product?.variants?.length).toBeGreaterThan(0)
      expect(data?.tenant.createdAt).toBeInstanceOf(Date)
      expect(data?.config.updatedAt).toBeInstanceOf(Date)
      expect(product?.createdAt).toBeInstanceOf(Date)
    })

    it('queries tenant by customDomain', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      const customDomain = `custom-${persisted.tenant.slug}.com`

      await db.update(tenants).set({ customDomain }).where(eq(tenants.id, persisted.tenant.id))

      const data = await getStorefrontDataBySlug(customDomain)
      expect(data).not.toBeNull()
      expect(data?.tenant.id).toBe(persisted.tenant.id)
    })
  })

  describe('metadata Generation Seam', () => {
    it('generates site metadata with canonical URL and OpenGraph for published tenant', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ packageTier: 'instan', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.description).toContain('Kopi Terbaik Sejak 2020')
      expect(meta.openGraph).toBeDefined()
      expect(meta.title).toEqual({
        default: 'Kopi Senja Nusantara | Website Resmi',
        template: '%s | Kopi Senja Nusantara',
      })
    })

    it('returns Site Not Found metadata for draft tenant on site route', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.title).toBe('Site Not Found')
    })

    it('returns maintenance robots noindex for locked tenant', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db.update(tenants).set({ status: 'locked' }).where(eq(tenants.id, persisted.tenant.id))

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.robots).toEqual({ follow: false, index: false })
      expect(meta.title).toContain('Masa Pembaruan Layanan')
    })
  })

  describe('publication Status & RSC Route Enforcement', () => {
    it('triggers notFound() when SitePage encounters non-existent tenant', async () => {
      await expect(
        SitePage({ params: Promise.resolve({ slug: 'ghost-tenant-404' }) }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
    })

    it('triggers notFound() on SitePage when tenant is still draft status', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)

      await expect(
        SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
    })

    it('triggers notFound() on SitePage when packageTier is null even if status is published (draft preview)', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ packageTier: null, status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.title).toBe('Site Not Found')

      await expect(
        SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
    })

    it('renders ExpiredSiteScreen on SitePage when tenant is locked', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db.update(tenants).set({ status: 'locked' }).where(eq(tenants.id, persisted.tenant.id))

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const expiredMarkup = renderToStaticMarkup(element)
      expect(expiredMarkup).toContain('Kopi Senja Nusantara')
      expect(expiredMarkup).toContain('Masa Pembaruan Layanan')
    })

    it('renders ExpiredSiteScreen on SitePage when siteActiveUntil is in the past', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000)
      await db
        .update(tenants)
        .set({ packageTier: 'instan', siteActiveUntil: pastDate, status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const expiredMarkup = renderToStaticMarkup(element)
      expect(expiredMarkup).toContain('Kopi Senja Nusantara')
      expect(expiredMarkup).toContain('Masa Pembaruan Layanan')
    })

    it('renders storefront successfully on SitePage for published tenant with RSC islands', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ businessType: 'fnb', packageTier: 'instan', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)
      expect(markup).not.toContain('Masa Pembaruan Layanan')
      expect(markup).toContain('Kopi Senja Nusantara')
      expect(markup).toContain('Kopi Susu Gula Aren')
      expect(markup).toContain('application/ld+json')
      expect(markup).toContain('CafeOrCoffeeShop')
    })

    it('hides draft and archived products on /site/[slug] and /preview/[tenantSlug] while rendering active products', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ packageTier: 'instan', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      await db.insert(products).values([
        {
          name: 'Secret Draft Roast',
          basePrice: 30000,
          organizationId: persisted.tenant.id,
          status: 'draft',
        },
        {
          name: 'Retired Seasonal Brew',
          basePrice: 28000,
          organizationId: persisted.tenant.id,
          status: 'archived',
        },
      ])

      const siteData = await getStorefrontDataBySlug(persisted.tenant.slug)
      expect(siteData?.products.map(p => p.name)).toEqual(['Kopi Susu Gula Aren'])

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)
      expect(markup).toContain('Kopi Susu Gula Aren')
      expect(markup).not.toContain('Secret Draft Roast')
      expect(markup).not.toContain('Retired Seasonal Brew')

      const ownerUserId = crypto.randomUUID()
      createdUserIds.push(ownerUserId)
      await db.insert(user).values({
        id: ownerUserId,
        name: 'Preview Owner',
        email: `preview-owner-${ownerUserId.slice(0, 6)}@growfin.test`,
        emailVerified: true,
      })
      await db.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: persisted.tenant.id,
        role: 'owner',
        userId: ownerUserId,
      })

      const sessionSpy = vi.spyOn(auth.api, 'getSession')
      sessionSpy.mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: persisted.tenant.id,
          userId: ownerUserId,
        }),
      )

      try {
        const previewElement = await PreviewPage({
          params: Promise.resolve({ tenantSlug: persisted.tenant.slug }),
        })
        const previewMarkup = renderToStaticMarkup(previewElement)
        expect(previewMarkup).toContain('Kopi Susu Gula Aren')
        expect(previewMarkup).not.toContain('Secret Draft Roast')
        expect(previewMarkup).not.toContain('Retired Seasonal Brew')
      } finally {
        sessionSpy.mockRestore()
      }
    })

    it('redirects expired custom domain requests to canonical subdomain and gates watermark by tier', async () => {
      const persisted = await persistGeneratedWebsite(mockWebsiteData)
      createdTenantIds.push(persisted.tenant.id)
      const customDomain = `expired-${persisted.tenant.slug}.com`
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000)

      await db
        .update(tenants)
        .set({
          customDomain,
          domainActiveUntil: pastDate,
          packageTier: 'pro_basic',
          siteActiveUntil: null,
          status: 'published',
        })
        .where(eq(tenants.id, persisted.tenant.id))

      const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: customDomain }),
      })
      expect(meta.robots).toEqual({ follow: false, index: false })

      await expect(SitePage({ params: Promise.resolve({ slug: customDomain }) })).rejects.toThrow(
        `NEXT_REDIRECT:https://${persisted.tenant.slug}.${baseDomain}`,
      )
      const subdomainElement = await SitePage({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      const growthMarkup = renderToStaticMarkup(subdomainElement)
      expect(growthMarkup).not.toContain('Masa Pembaruan Layanan')
      expect(growthMarkup).not.toContain('Buat Web Gratis')

      await db
        .update(tenants)
        .set({
          domainActiveUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          packageTier: 'instan',
        })
        .where(eq(tenants.id, persisted.tenant.id))

      const starterCustomMeta = await generateSiteMetadata({
        params: Promise.resolve({ slug: customDomain }),
      })
      expect(starterCustomMeta.robots).toEqual({ follow: false, index: false })

      await expect(SitePage({ params: Promise.resolve({ slug: customDomain }) })).rejects.toThrow(
        `NEXT_REDIRECT:https://${persisted.tenant.slug}.${baseDomain}`,
      )

      const starterElement = await SitePage({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      const starterMarkup = renderToStaticMarkup(starterElement)
      expect(starterMarkup).toContain('Buat Web Gratis')
    })
  })

  describe('bilingual Storefront Chrome & Merchant Content isolation (Ticket 94)', () => {
    it('renders English Storefront Chrome on SitePage and generateSiteMetadata when defaultLocale is "en" while preserving Merchant Content', async () => {
      const persisted = await persistGeneratedWebsite({
        ...mockWebsiteData,
        business: {
          ...mockWebsiteData.business,
          defaultLocale: 'en',
          tagline: 'Single Origin Artisans',
        },
      })
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ packageTier: 'instan', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.title).toEqual({
        default: 'Kopi Senja Nusantara | Official Website',
        template: '%s | Kopi Senja Nusantara',
      })
      expect(meta.openGraph).toMatchObject({ locale: 'en_US' })

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)

      // English Storefront Chrome
      expect(markup).toContain('Open Now')
      expect(markup).toContain('Browse Products &amp; Menu')
      expect(markup).toContain('Product Catalog')
      expect(markup).toContain('Search products...')
      // G2: Instan has no variant price differences, so the priced variant group is hidden at render
      expect(markup).not.toContain('Choose Options')
      expect(markup).toContain('About Us')
      expect(markup).toContain('Customer Reviews')
      expect(markup).toContain('View on Google Maps')
      expect(markup).not.toContain('Budi Santoso')
      expect(markup).not.toContain('Friendly service and outstanding product quality.')
      expect(markup).toContain('Photo Gallery')
      expect(markup).toContain('Operating Hours &amp; Location')
      expect(markup).toContain('Monday')
      expect(markup).toContain('Western Indonesia Time (WIB)')
      expect(markup).toContain('Page Navigation')
      expect(markup).toContain('Powered by MeracikWeb')
      expect(markup).toContain('Storefront by')
      expect(markup).toContain('Create Free Site')

      // Merchant Content stays untouched
      expect(markup).toContain('Kopi Senja Nusantara')
      expect(markup).toContain('Single Origin Artisans')
      expect(markup).toContain('Espresso Based')
      expect(markup).toContain('Kopi Susu Gula Aren')

      // Flipping defaultLocale to "id" switches Storefront Chrome dynamically without changing Merchant Content
      await db
        .update(tenants)
        .set({ defaultLocale: 'id' })
        .where(eq(tenants.id, persisted.tenant.id))

      const idMeta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(idMeta.title).toEqual({
        default: 'Kopi Senja Nusantara | Website Resmi',
        template: '%s | Kopi Senja Nusantara',
      })
      expect(idMeta.openGraph).toMatchObject({ locale: 'id_ID' })

      const idElement = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const idMarkup = renderToStaticMarkup(idElement)

      expect(idMarkup).toContain('Buka Sekarang')
      expect(idMarkup).toContain('Lihat Produk &amp; Menu')
      expect(idMarkup).toContain('Katalog Produk')
      expect(idMarkup).toContain('Cari produk...')
      expect(idMarkup).not.toContain('Pilih Opsi')
      expect(idMarkup).toContain('Tentang Kami')
      expect(idMarkup).toContain('Ulasan Pelanggan')
      expect(idMarkup).toContain('Lihat di Google Maps')
      expect(idMarkup).not.toContain('Budi Santoso')
      expect(idMarkup).not.toContain(
        'Pelayanan sangat ramah dan kualitas produk luar biasa memuaskan.',
      )
      expect(idMarkup).toContain('Galeri Foto')
      expect(idMarkup).toContain('Jam Operasional &amp; Lokasi')
      expect(idMarkup).toContain('Senin')
      expect(idMarkup).toContain('Waktu Indonesia Barat (WIB)')
      expect(idMarkup).toContain('Didukung oleh MeracikWeb')
      expect(idMarkup).toContain('Buat Web Gratis')

      // Merchant Content still intact
      expect(idMarkup).toContain('Kopi Senja Nusantara')
      expect(idMarkup).toContain('Single Origin Artisans')
      expect(idMarkup).toContain('Kopi Susu Gula Aren')

      // Switching timeZone to Asia/Makassar and Asia/Jayapura updates operating-hours label dynamically
      await db
        .update(tenants)
        .set({ defaultLocale: 'id', timeZone: 'Asia/Makassar' })
        .where(eq(tenants.id, persisted.tenant.id))
      const witaMarkup = renderToStaticMarkup(
        await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) }),
      )
      expect(witaMarkup).toContain('Waktu Indonesia Tengah (WITA)')
      expect(witaMarkup).not.toContain('Waktu Indonesia Barat (WIB)')

      await db
        .update(tenants)
        .set({ defaultLocale: 'en', timeZone: 'Asia/Jayapura' })
        .where(eq(tenants.id, persisted.tenant.id))
      const witMarkup = renderToStaticMarkup(
        await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) }),
      )
      expect(witMarkup).toContain('Eastern Indonesia Time (WIT)')
      expect(witMarkup).not.toContain('Western Indonesia Time (WIB)')
    })

    it('renders localized ExpiredSiteScreen and locked metadata in "en" when defaultLocale is "en"', async () => {
      const persisted = await persistGeneratedWebsite({
        ...mockWebsiteData,
        business: {
          ...mockWebsiteData.business,
          defaultLocale: 'en',
        },
      })
      createdTenantIds.push(persisted.tenant.id)
      await db.update(tenants).set({ status: 'locked' }).where(eq(tenants.id, persisted.tenant.id))

      const meta = await generateSiteMetadata({
        params: Promise.resolve({ slug: persisted.tenant.slug }),
      })
      expect(meta.title).toContain('Service Renewal Required')

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)
      expect(markup).toContain('Service Renewal Required')
      expect(markup).toContain('Open MeracikWeb Dashboard')
      expect(markup).toContain('Support via WhatsApp')
    })

    it('renders PreviewPage with Storefront Chrome driven by organization.defaultLocale', async () => {
      const ownerId = crypto.randomUUID()
      createdUserIds.push(ownerId)

      const persisted = await persistGeneratedWebsite({
        ...mockWebsiteData,
        business: {
          ...mockWebsiteData.business,
          defaultLocale: 'en',
        },
      })
      createdTenantIds.push(persisted.tenant.id)

      await db
        .insert(user)
        .values({
          id: ownerId,
          name: 'RSC Preview Owner',
          email: `rsc-preview-${ownerId}@growfin.test`,
          emailVerified: true,
        })
        .onConflictDoNothing()

      await db.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: persisted.tenant.id,
        role: 'owner',
        userId: ownerId,
      })

      const ownerSession = createMerchantSession({
        activeOrganizationId: persisted.tenant.id,
        userId: ownerId,
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(ownerSession)
      const enPreview = await PreviewPage({
        params: Promise.resolve({ tenantSlug: persisted.tenant.slug }),
      })
      const enMarkup = renderToStaticMarkup(enPreview)
      expect(enMarkup).toContain('Product Catalog')
      expect(enMarkup).toContain('Browse Products &amp; Menu')
      expect(enMarkup).toContain('Create Free Site')
      expect(enMarkup).toContain('Kopi Susu Gula Aren')

      await db
        .update(tenants)
        .set({ defaultLocale: 'id' })
        .where(eq(tenants.id, persisted.tenant.id))

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(ownerSession)
      const idPreview = await PreviewPage({
        params: Promise.resolve({ tenantSlug: persisted.tenant.slug }),
      })
      const idMarkup = renderToStaticMarkup(idPreview)
      expect(idMarkup).toContain('Katalog Produk')
      expect(idMarkup).toContain('Lihat Produk &amp; Menu')
      expect(idMarkup).toContain('Buat Web Gratis')
    })

    it('exposes bilingual Storefront Chrome slices for all Roast Craft blocks without defaultReviews', () => {
      const enChrome = getStorefrontChromeLabels('en')
      const idChrome = getStorefrontChromeLabels('id')

      expect('announcementBar' in enChrome).toBe(false)
      expect('announcementBar' in idChrome).toBe(false)
      expect(enChrome.headerNav.trayLabel).toBe('Cart')
      expect(idChrome.headerNav.trayLabel).toBe('Keranjang')
      expect(enChrome.story.defaultTitle).toBe('About Us')
      expect(idChrome.story.defaultTitle).toBe('Tentang Kami')
      expect(enChrome.featuredCategories.defaultTitle).toBe('Featured Categories')
      expect(idChrome.featuredCategories.defaultTitle).toBe('Kategori Pilihan')
      expect(enChrome.whatsappButton.defaultLabel).toBe('Chat on WhatsApp')
      expect(idChrome.whatsappButton.defaultLabel).toBe('Chat WhatsApp')
      expect('defaultReviews' in enChrome.reviews).toBe(false)
      expect('defaultReviews' in idChrome.reviews).toBe(false)
      expect(enChrome.expired.description).not.toContain('{businessName}')
      expect(enChrome.expired.supportWhatsAppGreeting).not.toContain('{businessName}')
      expect(enChrome.footer.copyright).not.toContain('{name}')
      expect(enChrome.footer.copyright).not.toContain('{year}')
      expect(enChrome.hero.defaultWhatsAppGreeting).not.toContain('{name}')
      expect(enChrome.whatsappButton.defaultGreeting).not.toContain('{name}')
      expect(idChrome.expired.description).not.toContain('{businessName}')
      expect(idChrome.expired.supportWhatsAppGreeting).not.toContain('{businessName}')
      expect(idChrome.footer.copyright).not.toContain('{name}')
      expect(idChrome.footer.copyright).not.toContain('{year}')
      expect(idChrome.hero.defaultWhatsAppGreeting).not.toContain('{name}')
      expect(idChrome.whatsappButton.defaultGreeting).not.toContain('{name}')
    })

    it('pre-formats static Tenant-scoped Storefront Chrome strings server-side when tenantName is provided', () => {
      const enChrome = getStorefrontChromeLabels('en', { tenantName: 'Kopi Senja', year: 2026 })
      const idChrome = getStorefrontChromeLabels('id', { tenantName: 'Kopi Senja', year: 2026 })

      expect(enChrome.footer.copyright).toBe('© 2026 Kopi Senja. All rights reserved.')
      expect(idChrome.footer.copyright).toBe('© 2026 Kopi Senja. Seluruh hak cipta dilindungi.')
      expect(enChrome.whatsappButton.defaultGreeting).toBe(
        'Hello Kopi Senja, I would like to ask a question.',
      )
      expect(idChrome.whatsappButton.defaultGreeting).toBe(
        'Halo Kopi Senja, saya ingin bertanya lebih lanjut.',
      )
      expect(enChrome.hero.defaultWhatsAppGreeting).toBe(
        'Hello Kopi Senja, I am interested in your products.',
      )
      expect(idChrome.hero.defaultWhatsAppGreeting).toBe(
        'Halo Kopi Senja, saya tertarik dengan produk Anda.',
      )
      expect(enChrome.expired.description).toContain('The storefront for Kopi Senja is currently')
      expect(idChrome.expired.description).toContain('Website Kopi Senja sedang dalam masa')
      expect(enChrome.expired.supportWhatsAppGreeting).toContain('website for Kopi Senja')
      expect(idChrome.expired.supportWhatsAppGreeting).toContain('website Kopi Senja')
    })

    it('ships zero "use client" directives across all 11 Roast Craft pure RSC block files', () => {
      const blocksDir = path.resolve(process.cwd(), 'src/features/storefront/blocks')
      const pureBlockFiles = [
        'announcement-bar.tsx',
        'catalog-card.tsx',
        'catalog-grid.tsx',
        'featured-categories.tsx',
        'gallery.tsx',
        'header-nav.tsx',
        'hero.tsx',
        'operating-hours.tsx',
        'reviews.tsx',
        'storefront-footer.tsx',
        'story.tsx',
        'whatsapp-button.tsx',
      ]

      for (const file of pureBlockFiles) {
        const source = fs.readFileSync(path.join(blocksDir, file), 'utf8')
        expect(source).not.toMatch(/^\s*['"]use client['"]/m)
      }
    })

    it('renders merchant-authored testimonials with zero Google star ratings and omits googleMapsUrl links when absent', async () => {
      const persisted = await persistGeneratedWebsite({
        ...mockWebsiteData,
        business: {
          ...mockWebsiteData.business,
          defaultLocale: 'en',
          googleMapsUrl: undefined,
          phone: '0215551234',
        },
      })
      createdTenantIds.push(persisted.tenant.id)

      const customBlocks: StorefrontBlock[] = [
        {
          id: 'blk-announcement',
          type: 'announcement_bar',
          content: { linkHref: '#catalog', linkLabel: 'Explore', text: 'Fresh roast today' },
          isVisible: true,
          region: 'header',
          sortOrder: 1,
        },
        {
          id: 'blk-header',
          type: 'header_nav',
          content: { showSearch: true, showTray: true },
          isVisible: true,
          region: 'header',
          sortOrder: 2,
        },
        {
          id: 'blk-hero',
          type: 'hero',
          content: { showOperationalBadge: true, title: 'Artisan Roast' },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
        {
          id: 'blk-categories',
          type: 'featured_categories',
          content: {},
          isVisible: true,
          region: 'sections',
          sortOrder: 2,
        },
        {
          id: 'blk-catalog',
          type: 'catalog_grid',
          content: { cols: 3 },
          isVisible: true,
          region: 'sections',
          sortOrder: 3,
        },
        {
          id: 'blk-story',
          type: 'story',
          content: { body: 'Slow roasted in small batches.' },
          isVisible: true,
          region: 'sections',
          sortOrder: 4,
        },
        {
          id: 'blk-gallery',
          type: 'gallery',
          content: {},
          isVisible: true,
          region: 'sections',
          sortOrder: 5,
        },
        {
          id: 'blk-hours',
          type: 'operating_hours',
          isVisible: true,
          region: 'sections',
          sortOrder: 6,
          content: {
            isOpen: false,
            schedules: [{ close: '20:00', day: 'monday', isClosed: false, open: '08:00' }],
          },
        },
        {
          id: 'blk-reviews',
          type: 'reviews',
          isVisible: true,
          region: 'sections',
          sortOrder: 7,
          content: {
            testimonials: [
              {
                authorName: 'Rina Kusuma',
                quote: 'Consistent pour-over every morning.',
                roleOrSource: 'Regular Guest',
              },
            ],
          },
        },
        {
          id: 'blk-footer',
          type: 'storefront_footer',
          content: { tagline: 'Bandung Coffee' },
          isVisible: true,
          region: 'footer',
          sortOrder: 1,
        },
        {
          id: 'blk-wa',
          type: 'whatsapp_button',
          content: {},
          isVisible: true,
          region: 'footer',
          sortOrder: 2,
        },
      ]

      await db
        .update(tenants)
        .set({ googleMapsUrl: null, packageTier: 'pro_basic', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))
      await db
        .update(storefrontConfigs)
        .set({ blocks: customBlocks })
        .where(
          and(
            eq(storefrontConfigs.organizationId, persisted.tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)

      expect(markup).toContain('Fresh roast today')
      expect(markup).toContain('Browse Products &amp; Menu')
      expect(markup).toContain('data-slot="featured-categories-block"')
      expect(markup).toContain('Featured Categories')
      expect(markup).toContain('Espresso Based')
      expect(markup).toContain('data-slot="catalog-grid-block"')
      expect(markup).toContain('Product Catalog')
      expect(markup).toContain('Kopi Susu Gula Aren')
      expect(markup).toContain('data-slot="gallery-block"')
      expect(markup).toContain('Photo Gallery')
      expect(markup).toContain('Slow roasted in small batches.')
      expect(markup).toContain('Monday')
      expect(markup).toContain('Closed')
      expect(markup).toContain('Consistent pour-over every morning.')
      expect(markup).toContain('Rina Kusuma')
      expect(markup).toContain('Regular Guest')
      expect(markup).not.toContain('lucide-star')
      expect(markup).not.toContain('4.9 rating')
      expect(markup).not.toContain('https://maps.google.com')
      expect(markup).not.toContain('View on Google Maps')
      expect(markup).not.toContain('data-slot="whatsapp-button"')
      expect(markup).not.toContain('https://wa.me/')
      expect(markup).not.toContain('Create Free Site')
    })

    it('renders floating whatsapp_button when tenant has a valid 628 mobile number', async () => {
      const persisted = await persistGeneratedWebsite({
        ...mockWebsiteData,
        business: {
          ...mockWebsiteData.business,
          defaultLocale: 'id',
          phone: '081234567890',
        },
      })
      createdTenantIds.push(persisted.tenant.id)
      await db
        .update(tenants)
        .set({ packageTier: 'instan', status: 'published' })
        .where(eq(tenants.id, persisted.tenant.id))

      const element = await SitePage({ params: Promise.resolve({ slug: persisted.tenant.slug }) })
      const markup = renderToStaticMarkup(element)

      expect(markup).toContain('data-slot="whatsapp-button"')
      expect(markup).toContain('https://wa.me/6281234567890')
      expect(markup).toContain('Chat WhatsApp')
    })

    it('renders AnnouncementBarBlock as pure RSC without dismiss button or client dismiss module', () => {
      const blocksDir = path.resolve(process.cwd(), 'src/features/storefront/blocks')
      expect(fs.existsSync(path.join(blocksDir, 'announcement-bar-dismiss.tsx'))).toBe(false)

      const markup = renderToStaticMarkup(
        createElement(AnnouncementBarBlock, {
          block: {
            id: 'blk-ann-rsc',
            type: 'announcement_bar',
            content: { linkHref: '#catalog', linkLabel: 'Order now', text: 'Fresh roast today' },
            isVisible: true,
            region: 'header',
            sortOrder: 1,
          },
        }),
      )

      expect(markup).toContain('Fresh roast today')
      expect(markup).toContain('Order now')
      expect(markup).not.toContain('<button')
    })

    it('omits HeroBlock description when content.description is empty instead of duplicating block title or tenant name', () => {
      const enChrome = getStorefrontChromeLabels('en', { tenantName: 'Kopi Senja' })
      const markup = renderToStaticMarkup(
        createElement(HeroBlock, {
          labels: enChrome.hero,
          block: {
            id: 'blk-hero-no-dup',
            type: 'hero',
            content: { subtitle: 'Fresh Daily', title: 'Kopi Senja' },
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
          },
          tenant: {
            id: 't-hero-1',
            name: 'Kopi Senja',
            address: null,
            businessType: 'fnb' as const,
            category: 'Coffee',
            city: null,
            createdAt: new Date(),
            customDomain: null,
            defaultLocale: 'en' as const,
            domainActiveUntil: null,
            googleMapsUrl: null,
            googlePlaceId: null,
            googlePlaceTypes: null,
            logo: null,
            metadata: null,
            operatingHours: {},
            packageTier: 'instan' as const,
            phone: null,
            siteActiveUntil: null,
            slug: 'kopi-senja',
            status: 'published' as const,
            timeZone: 'Asia/Jakarta' as const,
            transactionIntent: 'direct_order' as const,
            updatedAt: new Date(),
          },
        }),
      )

      expect(markup).toContain('Kopi Senja')
      expect(markup).toContain('Fresh Daily')
      expect(markup).not.toContain('Duplicate Candidate Title')
    })

    it('renders OperatingHoursBlock with canonical schedules and isClosed flags plus raw fallback', () => {
      const enChrome = getStorefrontChromeLabels('en')
      const markup = renderToStaticMarkup(
        createElement(OperatingHoursBlock, {
          labels: enChrome.operatingHours,
          block: {
            id: 'blk-hours-1',
            type: 'operating_hours',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
            content: {
              schedules: [
                { close: '21:00', day: 'monday', isClosed: false, open: '08:00' },
                { close: '21:00', day: 'tuesday', isClosed: true, open: '08:00' },
                { close: '21:00', day: 'wednesday', isClosed: true, open: '08:00' },
                { close: '21:00', day: 'thursday', isClosed: true, open: '08:00' },
              ],
            },
          },
          tenant: {
            id: 't-hours-1',
            name: 'Kopi Senja',
            address: 'Jl. Merdeka',
            businessType: 'fnb',
            category: 'Coffee',
            city: 'Bandung',
            createdAt: new Date(),
            customDomain: null,
            defaultLocale: 'en',
            domainActiveUntil: null,
            googleMapsUrl: null,
            googlePlaceId: null,
            googlePlaceTypes: null,
            logo: null,
            metadata: null,
            operatingHours: {},
            packageTier: 'instan',
            phone: null,
            siteActiveUntil: null,
            slug: 'kopi-senja',
            status: 'published',
            timeZone: 'Asia/Jakarta',
            transactionIntent: 'direct_order',
            updatedAt: new Date(),
          },
        }),
      )

      expect(markup).toContain('Monday')
      expect(markup).toContain('08:00 - 21:00')
      expect(markup).toContain('Tuesday')
      expect(markup).toContain('Wednesday')
      expect(markup).toContain('Thursday')
      expect(markup.match(/>Closed</g)?.length).toBeGreaterThanOrEqual(3)

      const rawFallbackMarkup = renderToStaticMarkup(
        createElement(OperatingHoursBlock, {
          labels: enChrome.operatingHours,
          block: {
            id: 'blk-hours-raw',
            type: 'operating_hours',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
            content: {
              raw: 'Mon-Sun 09:00 - 20:00',
            },
          },
          tenant: {
            id: 't-hours-2',
            name: 'Kopi Senja',
            address: null,
            businessType: 'fnb',
            category: 'Coffee',
            city: null,
            createdAt: new Date(),
            customDomain: null,
            defaultLocale: 'en',
            domainActiveUntil: null,
            googleMapsUrl: null,
            googlePlaceId: null,
            googlePlaceTypes: null,
            logo: null,
            metadata: null,
            operatingHours: {},
            packageTier: 'instan',
            phone: null,
            siteActiveUntil: null,
            slug: 'kopi-senja',
            status: 'published',
            timeZone: 'Asia/Jakarta',
            transactionIntent: 'direct_order',
            updatedAt: new Date(),
          },
        }),
      )
      expect(rawFallbackMarkup).toContain('Mon-Sun 09:00 - 20:00')
    })

    it('scopes pickStorefrontIntentChrome strictly to client island slices without RSC block dictionaries', () => {
      const intentChrome = pickStorefrontIntentChrome(getStorefrontChromeLabels('en'))
      expect(Object.keys(intentChrome).sort()).toEqual([
        'cart',
        'customization',
        'floatingSafetyTrigger',
        'intake',
        'intents',
        'validation',
        'whatsapp',
        'whatsappIntents',
      ])
    })
    it('exposes SEO helpers from storefront/server and excludes them from storefront client barrel', () => {
      expect('buildSiteMetadata' in storefrontClientBarrel).toBe(false)
      expect('buildLocalBusinessJsonLd' in storefrontClientBarrel).toBe(false)
      expect('getLocalBusinessType' in storefrontClientBarrel).toBe(false)
      expect('buildSiteMetadata' in storefrontServerBarrel).toBe(true)
      expect('buildLocalBusinessJsonLd' in storefrontServerBarrel).toBe(true)
      expect('getLocalBusinessType' in storefrontServerBarrel).toBe(true)
    })
  })
})
