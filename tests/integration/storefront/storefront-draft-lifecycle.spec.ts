import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontBlock, StorefrontTheme } from '@/db/schema/storefront'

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
import { getStorefrontDataBySlug } from '@/features/storefront/server'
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

describe('storefront draft lifecycle integration suite (Ticket 05)', () => {
  const userAId = crypto.randomUUID()
  const userBId = crypto.randomUUID()
  let tenantA: TestTenantFixture
  let tenantB: TestTenantFixture

  const baselineTheme: StorefrontTheme = {
    fontFamily: 'font-sans',
    layoutId: 'modern',
    themeColor: '#0055ff',
  }

  const baselineBlocks: StorefrontBlock[] = [
    {
      id: 'sec-hero-base',
      type: 'hero',
      content: { subtitle: 'Welcome to Store A', title: 'Baseline Hero' },
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    },
    {
      id: 'sec-catalog-base',
      type: 'catalog_grid',
      content: { description: 'Our items', title: 'Baseline Catalog' },
      isVisible: true,
      region: 'sections',
      sortOrder: 2,
    },
    {
      id: 'sec-footer-base',
      type: 'storefront_footer',
      content: { tagline: 'Baseline Footer' },
      isVisible: true,
      region: 'footer',
      sortOrder: 1,
    },
  ]

  beforeAll(async () => {
    await db.insert(user).values([
      {
        id: userAId,
        name: 'Merchant A',
        email: `merchant-a-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
      {
        id: userBId,
        name: 'Merchant B',
        email: `merchant-b-${Date.now()}@growfin.test`,
        emailVerified: true,
      },
    ])

    tenantA = await createTestTenant({
      name: 'Tenant Alpha',
      blocks: baselineBlocks,
      draftBlocks: baselineBlocks,
      draftTheme: baselineTheme,
      packageTier: 'pro_basic',
      theme: baselineTheme,
      userId: userAId,
    })

    tenantB = await createTestTenant({
      name: 'Tenant Beta',
      userId: userBId,
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieGet.mockReturnValue(undefined)
  })

  afterAll(async () => {
    await tenantA?.cleanup()
    await tenantB?.cleanup()
    await db.delete(user).where(eq(user.id, userAId))
    await db.delete(user).where(eq(user.id, userBId))
  })

  describe('seam 1: autosave draft isolation', () => {
    it('verifies draft updates do not alter public storefront query results before publication', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      const modifiedTheme: StorefrontTheme = {
        fontFamily: 'font-serif',
        layoutId: 'warm-editorial',
        themeColor: '#ff2200',
      }

      const modifiedBlocks: StorefrontBlock[] = [
        {
          id: 'sec-hero-draft',
          type: 'hero',
          content: { subtitle: 'Unpublished changes', title: 'Draft Staging Hero' },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
        {
          id: 'sec-catalog-draft',
          type: 'catalog_grid',
          content: { description: 'Updated secret items', title: 'Draft Catalog' },
          isVisible: true,
          region: 'sections',
          sortOrder: 2,
        },
      ]

      const saveResult = await saveStorefrontDraftAction({
        blocks: modifiedBlocks,
        theme: modifiedTheme,
      })

      expect(saveResult).toMatchObject({
        data: {
          blocks: normalizeStorefrontBlocks(modifiedBlocks),
          status: 'draft',
        },
      })

      // Assert draft row in database contains staged modifications
      const [draftRow] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      expect(draftRow).toBeDefined()
      expect(draftRow.theme).toEqual(modifiedTheme)
      expect(draftRow.blocks).toEqual(normalizeStorefrontBlocks(modifiedBlocks))

      // Assert published row in database remains at baseline
      const [publishedRow] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
      expect(publishedRow).toBeDefined()
      expect(publishedRow.theme).toEqual(baselineTheme)
      expect(publishedRow.blocks).toEqual(baselineBlocks)

      // Assert public loader output returns strictly published baseline
      const publicData = await getStorefrontDataBySlug(tenantA.slug)
      expect(publicData).not.toBeNull()
      expect(publicData?.config.status).toBe('published')
      expect(publicData?.config.theme).toEqual(baselineTheme)
      expect(publicData?.config.blocks).toEqual(normalizeStorefrontBlocks(baselineBlocks))
      // Verify editor revalidation was called
      expect(revalidatePath).toHaveBeenCalledWith('/dashboard/editor')
      expect(updateTag).not.toHaveBeenCalled()
    })

    it('preserves existing draft sections when only updating draft theme', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      const [draftBefore] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )

      const newTheme: StorefrontTheme = {
        fontFamily: 'font-sans',
        layoutId: 'compact',
        themeColor: '#10b981',
      }

      const result = await saveStorefrontDraftAction({ theme: newTheme })
      expect(result).toMatchObject({
        data: {
          blocks: draftBefore.blocks,
          status: 'draft',
          theme: newTheme,
        },
      })
    })

    it('rejects invalid section schema inputs with bilingual validationErrors', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      const invalidInput = {
        blocks: [
          {
            id: 'invalid-section',
            type: 'not_a_valid_section_type',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
          },
          {
            id: 'invalid-hero',
            type: 'hero',
            isVisible: 'not-a-boolean',
            region: 'sections',
            sortOrder: 'not-a-number',
          },
        ],
      }

      const idResult = await saveStorefrontDraftAction(invalidInput as never)
      expect(idResult.data).toBeUndefined()
      expect(idResult.serverError).toBeUndefined()
      expect(idResult.validationErrors).toEqual({
        formErrors: [],
        fieldErrors: {
          blocks: [
            'Input tidak valid',
            'Tipe data tidak sesuai (diharapkan boolean)',
            'Tipe data tidak sesuai (diharapkan number)',
          ],
        },
      })
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(updateTag).not.toHaveBeenCalled()

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enResult = await saveStorefrontDraftAction(invalidInput as never)
      expect(enResult.validationErrors).toEqual({
        formErrors: [],
        fieldErrors: {
          blocks: [
            'Invalid input',
            'Invalid value type (expected boolean)',
            'Invalid value type (expected number)',
          ],
        },
      })

      const newsletterResult = await saveStorefrontDraftAction({
        blocks: [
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
      expect(newsletterResult).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            blocks: ['Invalid input'],
          },
        },
      })

      mockCookieGet.mockReturnValue(undefined)
      const duplicatedAndThemeErrorsId = await saveStorefrontDraftAction({
        blocks: [
          {
            id: 'bad-1',
            type: 'unknown_a',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
          },
          {
            id: 'bad-2',
            type: 'unknown_b',
            isVisible: true,
            region: 'sections',
            sortOrder: 2,
          },
        ],
        theme: {
          fbType: 'INVALID_FB_TYPE',
          themeColor: 123,
        },
      } as never)
      expect(duplicatedAndThemeErrorsId).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            blocks: ['Input tidak valid'],
            theme: ['Tipe data tidak sesuai (diharapkan string)', 'Pilihan tidak valid'],
          },
        },
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const duplicatedAndThemeErrorsEn = await saveStorefrontDraftAction({
        blocks: [
          {
            id: 'bad-1',
            type: 'unknown_a',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
          },
          {
            id: 'bad-2',
            type: 'unknown_b',
            isVisible: true,
            region: 'sections',
            sortOrder: 2,
          },
        ],
        theme: {
          fbType: 'INVALID_FB_TYPE',
          themeColor: 123,
        },
      } as never)
      expect(duplicatedAndThemeErrorsEn).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            blocks: ['Invalid input'],
            theme: ['Invalid value type (expected string)', 'Invalid selection'],
          },
        },
      })
    })

    it('accepts empty or undefined input and rejects invalid block content via StorefrontConfigSchema in id and en', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      const emptyResult = await saveStorefrontDraftAction({})
      expect(emptyResult.data).toBeDefined()

      const undefinedResult = await saveStorefrontDraftAction(undefined)
      expect(undefinedResult.data).toBeDefined()

      const invalidBlockContent = {
        blocks: [
          {
            id: 'blk-catalog-invalid',
            type: 'catalog_grid' as const,
            content: { cols: 99 as unknown as 1 },
            isVisible: true,
            region: 'sections' as const,
            sortOrder: 1,
          },
        ],
      }

      const idContentError = await saveStorefrontDraftAction(invalidBlockContent)
      expect(idContentError).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            blocks: ['Input tidak valid'],
          },
        },
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enContentError = await saveStorefrontDraftAction(invalidBlockContent)
      expect(enContentError).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            blocks: ['Invalid input'],
          },
        },
      })
    })

    it('retains published sections and theme when creating draft if none exists and input sections are omitted', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      // 1. Temporarily delete draft config so none exists
      const [draft] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      await db.delete(storefrontConfigs).where(eq(storefrontConfigs.id, draft.id))

      // 2. Fetch published config to verify retention
      const [published] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      // 3. Save draft with ONLY theme update (omitting sections)
      const themeOnly: StorefrontTheme = {
        fontFamily: 'font-mono',
        layoutId: 'warm-editorial',
        themeColor: '#abcdef',
      }
      const saveRes = await saveStorefrontDraftAction({ theme: themeOnly })
      expect(saveRes).toMatchObject({
        data: {
          blocks: normalizeStorefrontBlocks(published.blocks),
          status: 'draft',
          theme: themeOnly,
        },
      })

      // 4. Verify in DB that sections were retained from published rather than empty []
      const [newDraftInDb] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      expect(newDraftInDb.blocks).toEqual(normalizeStorefrontBlocks(published.blocks))
      expect(newDraftInDb.blocks.length).toBeGreaterThan(0)
    })
  })

  describe('seam 2: transactional publishing', () => {
    it('synchronizes draft payload to published record and updates public loader output immediately', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      const [draftBefore] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      expect(draftBefore).toBeDefined()

      const publishResult = await publishStorefrontDraftAction()

      expect(publishResult).toMatchObject({
        data: {
          blocks: draftBefore.blocks,
          status: 'published',
          theme: draftBefore.theme,
        },
      })

      // Verify database published row matches draft payload
      const [publishedAfter] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
      expect(publishedAfter).toBeDefined()
      expect(publishedAfter.theme).toEqual(draftBefore.theme)
      expect(publishedAfter.blocks).toEqual(draftBefore.blocks)

      // Verify tenant updatedAt timestamp was updated transactionally
      const [persistedTenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, tenantA.tenantId))
      expect(persistedTenant.updatedAt).toBeDefined()

      // Verify public loader immediately serves newly published sections and theme
      const publicData = await getStorefrontDataBySlug(tenantA.slug)
      expect(publicData).not.toBeNull()
      expect(publicData?.config.theme).toEqual(draftBefore.theme)
      expect(publicData?.config.blocks).toEqual(draftBefore.blocks)

      // Verify revalidation calls for storefront and dashboard
      expect(revalidatePath).toHaveBeenCalledWith('/site/[slug]')
      expect(revalidatePath).toHaveBeenCalledWith(`/site/${tenantA.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/preview/${tenantA.slug}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${tenantA.slug}`)
      expect(updateTag).toHaveBeenCalledTimes(1)
    })

    it('returns error when attempting to publish when draft record is missing', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      // Temporarily remove draft config
      const [draft] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      await db.delete(storefrontConfigs).where(eq(storefrontConfigs.id, draft.id))

      const idResult = await publishStorefrontDraftAction()
      expect(idResult).toEqual({
        serverError: 'Konfigurasi draf tidak ditemukan',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enResult = await publishStorefrontDraftAction()
      expect(enResult).toEqual({
        serverError: 'Draft configuration not found',
      })

      // Restore draft config for subsequent tests
      await db.insert(storefrontConfigs).values({
        id: draft.id,
        blocks: draft.blocks,
        organizationId: tenantA.tenantId,
        status: 'draft',
        theme: draft.theme,
      })
    })
  })

  describe('seam 3: discard draft changes', () => {
    it('restores draft configuration to match published baseline and preserves live storefront', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      // 1. Stage an experimental draft update that merchant later wants to cancel
      const experimentalTheme: StorefrontTheme = {
        fontFamily: 'font-mono',
        layoutId: 'experimental',
        themeColor: '#123456',
      }
      const experimentalBlocks: StorefrontBlock[] = [
        {
          id: 'sec-discard-me',
          type: 'hero',
          content: { title: 'Discard Me' },
          isVisible: false,
          region: 'sections',
          sortOrder: 1,
        },
      ]

      const saveResult = await saveStorefrontDraftAction({
        blocks: experimentalBlocks,
        theme: experimentalTheme,
      })
      expect(saveResult.data).toBeDefined()

      // 2. Fetch current published baseline
      const [publishedBaseline] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      // 3. Execute discard action
      const discardResult = await discardStorefrontDraftAction()
      expect(discardResult).toMatchObject({
        data: {
          blocks: normalizeStorefrontBlocks(publishedBaseline.blocks),
          status: 'draft',
          theme: publishedBaseline.theme,
        },
      })

      // 4. Verify draft row in database is now identical to published baseline
      const [draftAfterDiscard] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      expect(draftAfterDiscard.theme).toEqual(publishedBaseline.theme)
      expect(draftAfterDiscard.blocks).toEqual(publishedBaseline.blocks)

      // 5. Verify public loader output is unaffected and matches published baseline
      const publicData = await getStorefrontDataBySlug(tenantA.slug)
      expect(publicData).not.toBeNull()
      expect(publicData?.config.theme).toEqual(publishedBaseline.theme)
      expect(publicData?.config.blocks).toEqual(normalizeStorefrontBlocks(publishedBaseline.blocks))

      // Verify editor revalidation was called
      expect(revalidatePath).toHaveBeenCalledWith('/dashboard/editor')
      expect(updateTag).not.toHaveBeenCalled()
    })

    it('creates draft configuration from published record if draft config was absent before discard', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      // Temporarily delete draft config
      await db
        .delete(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )

      const [published] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      const discardResult = await discardStorefrontDraftAction()
      expect(discardResult).toMatchObject({
        data: {
          blocks: normalizeStorefrontBlocks(published.blocks),
          status: 'draft',
          theme: published.theme,
        },
      })

      const [restoredDraft] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      expect(restoredDraft).toBeDefined()
      expect(restoredDraft.theme).toEqual(published.theme)
    })

    it('returns error when attempting to discard if no published configuration exists', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userAId }),
      )

      // Temporarily delete published config
      const [published] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
      await db.delete(storefrontConfigs).where(eq(storefrontConfigs.id, published.id))

      const idDiscardRes = await discardStorefrontDraftAction()
      expect(idDiscardRes).toEqual({
        serverError: 'Tidak ada konfigurasi yang dipublikasikan untuk dipulihkan',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enDiscardRes = await discardStorefrontDraftAction()
      expect(enDiscardRes).toEqual({
        serverError: 'No published configuration found to discard to',
      })

      // Restore published config
      await db.insert(storefrontConfigs).values({
        id: published.id,
        blocks: published.blocks,
        organizationId: tenantA.tenantId,
        status: 'published',
        theme: published.theme,
      })
    })
  })

  describe('seam 4: cross-tenant isolation & authorization guard', () => {
    it('rejects unauthenticated requests across all draft lifecycle actions', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())

      const saveRes = await saveStorefrontDraftAction({
        theme: { themeColor: '#000000' },
      })
      expect(saveRes).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })

      const publishRes = await publishStorefrontDraftAction()
      expect(publishRes).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const discardRes = await discardStorefrontDraftAction()
      expect(discardRes).toEqual({
        serverError: 'Your session has expired. Please sign in again.',
      })

      expect(revalidatePath).not.toHaveBeenCalled()
      expect(updateTag).not.toHaveBeenCalled()
    })

    it('rejects unauthenticated requests when session user id is missing', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

      const result = await saveStorefrontDraftAction({
        theme: { themeColor: '#ff0000' },
      })

      expect(result).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(updateTag).not.toHaveBeenCalled()
    })

    it('rejects cross-tenant draft mutations when merchant B attempts modifying merchant A tenant', async () => {
      // Authenticated as Merchant B
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: tenantA.tenantId, userId: userBId }),
      )

      // Capture merchant A draft and published configs before tampering attempt
      const [aDraftBefore] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      const [aPublishedBefore] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      // 1. Merchant B attempts to save draft on Tenant A
      const saveRes = await saveStorefrontDraftAction({
        theme: { themeColor: '#666666' },
      })
      expect(saveRes).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })

      // 2. Merchant B attempts to publish Tenant A draft
      const publishRes = await publishStorefrontDraftAction()
      expect(publishRes).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })

      // 3. Merchant B attempts to discard Tenant A draft
      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const discardRes = await discardStorefrontDraftAction()
      expect(discardRes).toEqual({
        serverError: 'Tenant not found or forbidden',
      })

      // Assert database state for Tenant A remained untouched
      const [aDraftAfter] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
      const [aPublishedAfter] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenantA.tenantId),
            eq(storefrontConfigs.status, 'published'),
          ),
        )

      expect(aDraftAfter.theme).toEqual(aDraftBefore.theme)
      expect(aDraftAfter.blocks).toEqual(aDraftBefore.blocks)
      expect(aPublishedAfter.theme).toEqual(aPublishedBefore.theme)
      expect(aPublishedAfter.blocks).toEqual(aPublishedBefore.blocks)

      // Assert no unauthorized revalidation was triggered
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(updateTag).not.toHaveBeenCalled()
    })

    it('rejects draft operations on non-existent tenants', async () => {
      const nonExistentTenantId = crypto.randomUUID()
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: nonExistentTenantId, userId: userAId }),
      )

      const saveRes = await saveStorefrontDraftAction({
        theme: { themeColor: '#123456' },
      })
      expect(saveRes).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })

      const publishRes = await publishStorefrontDraftAction()
      expect(publishRes).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })

      const discardRes = await discardStorefrontDraftAction()
      expect(discardRes).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })
    })
  })
})
