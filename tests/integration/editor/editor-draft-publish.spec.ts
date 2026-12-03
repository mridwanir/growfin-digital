import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontBlock, StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'

import { and, eq } from 'drizzle-orm'
import { revalidatePath, updateTag } from 'next/cache'
import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { organization as tenants, user } from '@/db/schema/auth'
import { storefrontConfigs } from '@/db/schema/storefront'
import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '@/features/editor/server'
import { normalizeStorefrontBlocks } from '@/features/storefront'
import { getStorefrontDataBySlug, getStorefrontDraftDataBySlug } from '@/features/storefront/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>()

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    get: mockCookieGet,
  })),
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}))
describe('Storefront Editor draft save and transactional publish integration suite (Ticket 06)', () => {
  const merchantUserId = crypto.randomUUID()
  const otherUserId = crypto.randomUUID()
  let fixture: TestTenantFixture

  const baselineTheme: StorefrontTheme = {
    fontFamily: 'font-sans',
    layoutId: 'artisan',
    themeColor: '#059669',
  }

  const baselineSections: StorefrontSection[] = [
    {
      id: 'sec-hero',
      type: 'hero',
      isVisible: true,
      sortOrder: 1,
      content: {
        description: 'Baseline hero description for testing.',
        primaryButtonText: 'Order Now',
        subtitle: 'Specialty Coffee Roasters',
        title: 'Original Baseline Hero',
      },
    },
    {
      id: 'sec-catalog',
      type: 'catalog',
      isVisible: true,
      sortOrder: 2,
      content: {
        description: 'Baseline catalog of beverages and beans.',
        title: 'Original Baseline Catalog',
      },
    },
    {
      id: 'sec-reviews',
      type: 'reviews',
      isVisible: true,
      sortOrder: 3,
      content: {
        description: 'Customer opinions and reviews.',
        title: 'Original Baseline Reviews',
      },
    },
    {
      id: 'sec-footer',
      type: 'footer',
      isVisible: true,
      sortOrder: 4,
      content: {
        copyright: '© 2026 Kopi Artisan',
      },
    },
  ]

  beforeAll(async () => {
    await db.insert(user).values([
      {
        id: merchantUserId,
        name: 'Merchant Test Owner',
        email: `merchant-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
      {
        id: otherUserId,
        name: 'Other Tenant Merchant',
        email: `intruder-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
    ])

    fixture = await createTestTenant({
      name: 'Editor Integration Store',
      draftSections: baselineSections,
      draftTheme: baselineTheme,
      packageTier: 'growth',
      sections: baselineSections,
      theme: baselineTheme,
      userId: merchantUserId,
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieGet.mockReturnValue(undefined)
  })

  afterAll(async () => {
    await fixture?.cleanup()
    await db.delete(user).where(eq(user.id, merchantUserId))
    await db.delete(user).where(eq(user.id, otherUserId))
  })

  it('mutates draft record with reordered sections and updated content via saveStorefrontDraftAction without touching published config', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantUserId }),
    )

    const updatedTheme: StorefrontTheme = {
      fontFamily: 'font-serif',
      layoutId: 'bold',
      themeColor: '#047857',
    }

    // Reorder sections: Catalog moves to sortOrder 1, Hero moves to sortOrder 2, Reviews hidden at 3, Footer at 4
    const updatedSections: StorefrontSection[] = [
      {
        id: 'sec-catalog',
        type: 'catalog',
        isVisible: true,
        sortOrder: 1,
        content: {
          description: 'Disajikan hangat dari biji arabika pilihan lokal.',
          title: 'Menu Musiman Pilihan',
        },
      },
      {
        id: 'sec-hero',
        type: 'hero',
        isVisible: true,
        sortOrder: 2,
        content: {
          description: 'Pengalaman rasa kopi terbaik di setiap cangkir.',
          primaryButtonText: 'Beli Sekarang',
          subtitle: 'Kopi Specialty & Roastery Nusantara',
          title: 'Seduhan Kopi Artisan Juara',
        },
      },
      {
        id: 'sec-reviews',
        type: 'reviews',
        isVisible: false,
        sortOrder: 3,
        content: {
          description: 'Ulasan asli pelanggan setia kami.',
          googleMapsUrl: 'https://maps.google.com/?cid=77777',
          title: 'Testimoni Pelanggan',
        },
      },
      {
        id: 'sec-footer',
        type: 'footer',
        isVisible: true,
        sortOrder: 4,
        content: {
          copyright: '© 2026 Kopi Artisan Juara',
        },
      },
    ]

    const saveResult = await saveStorefrontDraftAction({
      sections: updatedSections,
      theme: updatedTheme,
    })

    const expectedNormalizedSections = normalizeStorefrontBlocks(updatedSections)

    expect(saveResult).toMatchObject({
      data: {
        sections: expectedNormalizedSections,
        status: 'draft',
        theme: updatedTheme,
      },
    })

    // 1. Verify draft record in database contains the normalized 3-region blocks and theme
    const [draftInDb] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )

    expect(draftInDb).toBeDefined()
    expect(draftInDb.sections).toEqual(expectedNormalizedSections)
    expect(draftInDb.theme).toEqual(updatedTheme)
    const savedBlocks = draftInDb.sections as StorefrontBlock[]
    // Synthesized header_nav in header region at sortOrder 1
    expect(savedBlocks[0]?.region).toBe('header')
    expect(savedBlocks[0]?.type).toBe('header_nav')
    expect(savedBlocks[0]?.sortOrder).toBe(1)
    // Catalog mapped to catalog_grid in sections at sortOrder 1
    expect(savedBlocks[1]?.id).toBe('sec-catalog')
    expect(savedBlocks[1]?.type).toBe('catalog_grid')
    expect(savedBlocks[1]?.sortOrder).toBe(1)
    // Hero in sections at sortOrder 2
    expect(savedBlocks[2]?.id).toBe('sec-hero')
    expect(savedBlocks[2]?.sortOrder).toBe(2)
    // Reviews in sections at sortOrder 3 with isVisible false
    expect(savedBlocks[3]?.id).toBe('sec-reviews')
    expect(savedBlocks[3]?.isVisible).toBe(false)
    // Footer mapped to storefront_footer in footer at sortOrder 1
    expect(savedBlocks[4]?.id).toBe('sec-footer')
    expect(savedBlocks[4]?.region).toBe('footer')
    expect(savedBlocks[4]?.type).toBe('storefront_footer')
    expect(savedBlocks[4]?.sortOrder).toBe(1)
    // 2. Verify published record in database is completely unmodified
    const [publishedInDb] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'published'),
        ),
      )

    expect(publishedInDb).toBeDefined()
    expect(publishedInDb.sections).toEqual(baselineSections)
    expect(publishedInDb.theme).toEqual(baselineTheme)
    // Hero remains at sortOrder 1 in published record
    expect((publishedInDb.sections as StorefrontSection[])[0]?.id).toBe('sec-hero')
    expect((publishedInDb.sections as StorefrontSection[])[0]?.sortOrder).toBe(1)
    expect((publishedInDb.sections as StorefrontSection[])[2]?.isVisible).toBe(true)

    // 3. Verify editor cache path revalidation was requested
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/editor')
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('confirms draft edits are not visible in public loader getStorefrontDataBySlug until published', async () => {
    // Public loader serves live published storefront by slug
    const publicData = await getStorefrontDataBySlug(fixture.slug)

    expect(publicData).not.toBeNull()
    expect(publicData?.tenant.id).toBe(fixture.tenantId)
    expect(publicData?.config.status).toBe('published')

    // Public loader returns baseline theme, not the draft theme
    expect(publicData?.config.theme).toEqual(baselineTheme)
    expect(publicData?.config.theme?.layoutId).toBe('artisan')

    // Public loader returns normalized baseline blocks, not the reordered or updated draft blocks
    expect(publicData?.config.sections).toEqual(normalizeStorefrontBlocks(baselineSections))
    const publicSections = publicData?.config.sections ?? []
    expect(publicSections[1]?.id).toBe('sec-hero')
    expect(publicSections[1]?.sortOrder).toBe(1)
    expect(publicSections[1]?.content.title).toBe('Original Baseline Hero')
    expect(publicSections[2]?.id).toBe('sec-catalog')
    expect(publicSections[2]?.type).toBe('catalog_grid')
    expect(publicSections[2]?.sortOrder).toBe(2)
    expect(publicSections[3]?.isVisible).toBe(true)

    // Compare with draft loader which must expose the draft staged modifications
    const draftData = await getStorefrontDraftDataBySlug(fixture.slug)
    expect(draftData).not.toBeNull()
    expect(draftData?.config.status).toBe('draft')
    expect(draftData?.config.theme?.layoutId).toBe('bold')
    const draftSections = draftData?.config.sections ?? []
    expect(draftSections[1]?.id).toBe('sec-catalog')
    expect(draftSections[1]?.type).toBe('catalog_grid')
    expect(draftSections[1]?.sortOrder).toBe(1)
    expect(draftSections[2]?.id).toBe('sec-hero')
    expect(draftSections[2]?.sortOrder).toBe(2)
    expect(draftSections[3]?.isVisible).toBe(false)
  })

  it('transactionally commits draft to published record on publishStorefrontDraftAction and updates tenants.updatedAt', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantUserId }),
    )

    // Capture tenant updatedAt before publishing
    const [tenantBefore] = await db
      .select({ updatedAt: tenants.updatedAt })
      .from(tenants)
      .where(eq(tenants.id, fixture.tenantId))

    // Capture draft state to verify publish synchronizes exact payload
    const [draftBeforePublish] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )

    expect(draftBeforePublish).toBeDefined()

    // Execute publish action
    const publishResult = await publishStorefrontDraftAction()

    expect(publishResult).toMatchObject({
      data: {
        sections: draftBeforePublish.sections,
        status: 'published',
        theme: draftBeforePublish.theme,
      },
    })

    // 1. Verify published row in database matches draft theme & sections
    const [publishedAfter] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'published'),
        ),
      )

    expect(publishedAfter).toBeDefined()
    expect(publishedAfter.sections).toEqual(draftBeforePublish.sections)
    expect(publishedAfter.theme).toEqual(draftBeforePublish.theme)

    const publishedSections = publishedAfter.sections as StorefrontBlock[]
    expect(publishedSections[1]?.id).toBe('sec-catalog')
    expect(publishedSections[1]?.type).toBe('catalog_grid')
    expect(publishedSections[1]?.sortOrder).toBe(1)
    expect(publishedSections[2]?.id).toBe('sec-hero')
    expect(publishedSections[2]?.sortOrder).toBe(2)
    expect(publishedSections[3]?.isVisible).toBe(false)

    // 2. Verify tenants.updatedAt was updated transactionally
    const [tenantAfter] = await db
      .select({ updatedAt: tenants.updatedAt })
      .from(tenants)
      .where(eq(tenants.id, fixture.tenantId))

    expect(tenantAfter.updatedAt.getTime()).toBeGreaterThanOrEqual(tenantBefore.updatedAt.getTime())

    // 3. Verify public loader now serves the newly published draft content immediately
    const publicDataAfterPublish = await getStorefrontDataBySlug(fixture.slug)
    expect(publicDataAfterPublish).not.toBeNull()
    expect(publicDataAfterPublish?.config.status).toBe('published')
    expect(publicDataAfterPublish?.config.theme).toEqual(draftBeforePublish.theme)
    expect(publicDataAfterPublish?.config.sections).toEqual(draftBeforePublish.sections)

    const liveSections = publicDataAfterPublish?.config.sections ?? []
    expect(liveSections[1]?.id).toBe('sec-catalog')
    expect(liveSections[1]?.sortOrder).toBe(1)
    expect(liveSections[1]?.content.title).toBe('Menu Musiman Pilihan')
    expect(liveSections[2]?.id).toBe('sec-hero')
    expect(liveSections[2]?.sortOrder).toBe(2)
    expect(liveSections[2]?.content.title).toBe('Seduhan Kopi Artisan Juara')
    expect(liveSections[3]?.isVisible).toBe(false)

    // 4. Verify cache revalidations triggered on publish
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
    expect(revalidatePath).toHaveBeenCalledWith(`/site/${fixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/preview/${fixture.slug}`)
    expect(updateTag).toHaveBeenCalledWith(`storefront-${fixture.slug}`)
    expect(updateTag).toHaveBeenCalledTimes(1)
  })

  it('rejects unauthenticated and cross-tenant unauthorized draft operations with localized errors and zero database side-effects', async () => {
    // 1. Unauthenticated saveStorefrontDraftAction (default id locale)
    vi.spyOn(auth, 'getSession').mockResolvedValue(createUnauthenticatedSession())

    const unauthSaveId = await saveStorefrontDraftAction({
      theme: { layoutId: 'intruder-layout' },
    })
    expect(unauthSaveId).toEqual({
      serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
    })

    // 2. Unauthenticated publishStorefrontDraftAction (en locale)
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
    const unauthPublishEn = await publishStorefrontDraftAction()
    expect(unauthPublishEn).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })

    // 3. Cross-tenant merchant attempting to save draft (id locale)
    mockCookieGet.mockReturnValue(undefined)
    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: otherUserId }),
    )

    const forbiddenSaveId = await saveStorefrontDraftAction({
      theme: { layoutId: 'intruder-layout' },
    })
    expect(forbiddenSaveId).toEqual({
      serverError: 'Bisnis tidak ditemukan atau akses ditolak',
    })

    // 4. Cross-tenant merchant attempting to publish draft (en locale)
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
    const forbiddenPublishEn = await publishStorefrontDraftAction()
    expect(forbiddenPublishEn).toEqual({
      serverError: 'Tenant not found or forbidden',
    })

    // 5. Verify database records remain unaffected
    const [draftInDb] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, fixture.tenantId),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
    expect(draftInDb.theme).not.toEqual(expect.objectContaining({ layoutId: 'intruder-layout' }))
  })

  it('resolves active organization from session when tenantId is omitted in draft actions', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantUserId }),
    )

    const saveRes = await saveStorefrontDraftAction({
      theme: { fontFamily: 'font-mono', layoutId: 'artisan', themeColor: '#10b981' },
    })

    expect(saveRes.data).toBeDefined()
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/editor')

    const pubRes = await publishStorefrontDraftAction()
    expect(pubRes.data).toBeDefined()
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('returns sanitized SafeActionResult serverError failures when server errors occur in save, publish, or discard actions', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth, 'getSession').mockRejectedValueOnce(
        new Error('Postgres ECONNREFUSED internal stack'),
      )
      const saveErrId = await saveStorefrontDraftAction({ theme: { layoutId: 'artisan' } })
      expect(saveErrId).toEqual({
        serverError: 'Terjadi kesalahan',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenantId, userId: merchantUserId }),
      )
      vi.mocked(revalidatePath).mockImplementationOnce(() => {
        throw new Error('revalidatePath exploded: table storefront_configs')
      })
      const publishErrEn = await publishStorefrontDraftAction()
      expect(publishErrEn).toEqual({
        serverError: 'An error occurred',
      })

      mockCookieGet.mockReturnValue(undefined)
      vi.spyOn(auth, 'getSession').mockRejectedValueOnce(
        new Error('SELECT * FROM storefront_configs failed'),
      )
      const discardErrId = await discardStorefrontDraftAction()
      expect(discardErrId).toEqual({
        serverError: 'Terjadi kesalahan',
      })
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('strips unauthorized custom CTA overrides on draft and Starter tenants in saveStorefrontDraftAction', async () => {
    const starterOwnerId = crypto.randomUUID()
    await db.insert(user).values({
      id: starterOwnerId,
      name: 'Starter Owner',
      email: `starter-${Date.now()}@growfin.test`,
      emailVerified: true,
    })

    const starterFixture = await createTestTenant({
      name: 'Starter Store',
      packageTier: 'starter',
      status: 'published',
      userId: starterOwnerId,
    })

    try {
      vi.spyOn(auth, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: starterFixture.tenantId,
          userId: starterOwnerId,
        }),
      )

      const saveResult = await saveStorefrontDraftAction({
        sections: [
          {
            id: 'blk-ann',
            type: 'announcement_bar',
            isVisible: true,
            region: 'header',
            sortOrder: 1,
            content: {
              linkHref: '#catalog',
              linkLabel: 'Tampered Link Label',
              text: 'Allowed Banner Text',
            },
          },
          {
            id: 'sec-hero',
            type: 'hero',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
            content: {
              primaryButtonText: 'Tampered Primary CTA',
              secondaryButtonText: 'Tampered Secondary CTA',
              subtitle: 'Allowed Subtitle',
              title: 'Allowed Title',
              whatsappButtonText: 'Tampered WhatsApp CTA',
            },
          },
          {
            id: 'blk-wa',
            type: 'whatsapp_button',
            isVisible: true,
            region: 'footer',
            sortOrder: 1,
            content: {
              label: 'Tampered WA Label',
              prefillMessage: 'Allowed Prefill',
            },
          },
        ],
      })

      expect(saveResult).toMatchObject({
        data: {
          sections: [
            {
              id: 'blk-ann',
              type: 'announcement_bar',
              region: 'header',
              content: {
                linkHref: '#catalog',
                text: 'Allowed Banner Text',
              },
            },
            {
              id: 'sec-hero',
              type: 'hero',
              region: 'sections',
              content: {
                subtitle: 'Allowed Subtitle',
                title: 'Allowed Title',
              },
            },
            {
              id: 'blk-wa',
              type: 'whatsapp_button',
              region: 'footer',
              content: {
                prefillMessage: 'Allowed Prefill',
              },
            },
          ],
        },
      })

      const rejectedNewsletterId = await saveStorefrontDraftAction({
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
      } as never)
      expect(rejectedNewsletterId).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            sections: ['Input tidak valid'],
          },
        },
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const rejectedNewsletterEn = await saveStorefrontDraftAction({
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
      } as never)
      expect(rejectedNewsletterEn).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            sections: ['Invalid input'],
          },
        },
      })
    } finally {
      await starterFixture.cleanup()
      await db.delete(user).where(eq(user.id, starterOwnerId))
    }
  })

  it('revalidates customDomain storefront path and cache tag on publishStorefrontDraftAction when customDomain is set', async () => {
    const domainOwnerId = crypto.randomUUID()
    await db.insert(user).values({
      id: domainOwnerId,
      name: 'Domain Editor Merchant',
      email: `domain-editor-${Date.now()}@growfin.test`,
      emailVerified: true,
    })

    const domainFixture = await createTestTenant({
      name: 'Domain Editor Store',
      customDomain: `editor-${Date.now()}.example`,
      draftSections: baselineSections,
      draftTheme: baselineTheme,
      packageTier: 'growth',
      sections: baselineSections,
      status: 'published',
      theme: baselineTheme,
      userId: domainOwnerId,
    })

    try {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: domainFixture.tenantId,
          userId: domainOwnerId,
        }),
      )

      const publishRes = await publishStorefrontDraftAction()
      expect(publishRes.data).toBeDefined()

      expect(revalidatePath).toHaveBeenCalledWith(`/site/${domainFixture.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/preview/${domainFixture.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/site/${domainFixture.tenant.customDomain}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${domainFixture.slug}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${domainFixture.tenant.customDomain}`)
    } finally {
      await domainFixture.cleanup()
      await db.delete(user).where(eq(user.id, domainOwnerId))
    }
  })
})
