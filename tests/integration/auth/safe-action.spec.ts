import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { eq, inArray } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import crypto from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  ActionServerError,
  authActionClient,
  extractPgErrorInfo,
  flattenNestedValidationErrors,
  publicActionClient,
  resolveActionLocale,
  returnValidationErrors,
  tenantActionClient,
} from '@/lib/safe-action'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>()

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    get: mockCookieGet,
  })),
}))

describe('shared next-safe-action clients and middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieGet.mockReturnValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('publicActionClient, locale resolution, and localized validation', () => {
    it('resolves locale from explicit override, then NEXT_LOCALE cookie, defaulting to id', async () => {
      expect(await resolveActionLocale()).toBe('id')

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      expect(await resolveActionLocale()).toBe('en')
      expect(await resolveActionLocale('id')).toBe('id')
      expect(await resolveActionLocale('fr')).toBe('en')
    })

    it('returns flattened localized validationErrors with full multi-segment paths without mutating global Zod config', async () => {
      const plainSchema = z.object({ name: z.string().min(1) })
      const initialPlainParse = plainSchema.safeParse({ name: '' })
      expect(initialPlainParse.success).toBe(false)
      const initialDefaultMessage = initialPlainParse.error?.issues[0]?.message

      const buildNestedProductSchema = (
        tCatalog: LocaleTranslator<'catalog'>,
        tCommon: LocaleTranslator<'common'>,
      ) => {
        const requiredName = tCatalog('validation.productNameRequired')
        const requiredVariantName = tCatalog('validation.variantNameRequired')
        const requiredOptionLabel = tCatalog('validation.optionLabelRequired')

        return z.object({
          name: z.string({ error: requiredName }).trim().min(1, requiredName),
          locale: z.enum(['id', 'en']).optional(),
          price: z
            .number()
            .int()
            .min(1000, tCommon('validation.minNumber', { minimum: '1000' })),
          variants: z
            .array(
              z.object({
                name: z.string({ error: requiredVariantName }).trim().min(1, requiredVariantName),
                options: z
                  .array(
                    z.object({
                      label: z
                        .string({ error: requiredOptionLabel })
                        .trim()
                        .min(1, requiredOptionLabel),
                      priceModifier: z
                        .number()
                        .int()
                        .min(0, tCommon('validation.minNumber', { minimum: '0' })),
                    }),
                  )
                  .min(1, tCatalog('validation.variantOptionsMin')),
              }),
            )
            .optional(),
        })
      }

      const testAction = publicActionClient
        .inputSchema(
          async (_prevSchema, { clientInput }) => {
            const overrideLocale =
              clientInput !== null && typeof clientInput === 'object' && 'locale' in clientInput
                ? clientInput.locale
                : undefined
            const locale = await resolveActionLocale(overrideLocale)
            return buildNestedProductSchema(
              createLocaleTranslator(locale, 'catalog'),
              createLocaleTranslator(locale, 'common'),
            )
          },
          { handleValidationErrorsShape: flattenNestedValidationErrors },
        )
        .action(async ({ ctx, parsedInput }) => ({
          locale: ctx.locale,
          parsedInput,
        }))

      const invalidPayload = {
        name: '',
        price: 500,
        variants: [
          {
            name: '',
            options: [{ label: '', priceModifier: -100 }],
          },
        ],
      }

      const idResult = await testAction(invalidPayload)
      expect(idResult.data).toBeUndefined()
      expect(idResult.serverError).toBeUndefined()
      expect(idResult.validationErrors).toEqual({
        formErrors: [],
        fieldErrors: {
          name: ['Nama produk wajib diisi'],
          price: ['Nilai minimal adalah 1000'],
          'variants.0.name': ['Nama varian wajib diisi'],
          'variants.0.options.0.label': ['Label opsi varian wajib diisi'],
          'variants.0.options.0.priceModifier': ['Nilai minimal adalah 0'],
        },
      })
      const afterIdPlainParse = plainSchema.safeParse({ name: '' })
      expect(afterIdPlainParse.error?.issues[0]?.message).toBe(initialDefaultMessage)

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )

      const [enResult, idOverrideResult] = await Promise.all([
        testAction(invalidPayload),
        testAction({ ...invalidPayload, locale: 'id' }),
      ])

      expect(enResult.validationErrors).toEqual({
        formErrors: [],
        fieldErrors: {
          name: ['Product name is required'],
          price: ['Value must be at least 1000'],
          'variants.0.name': ['Variant name is required'],
          'variants.0.options.0.label': ['Option label is required'],
          'variants.0.options.0.priceModifier': ['Value must be at least 0'],
        },
      })
      expect(idOverrideResult.validationErrors).toEqual({
        formErrors: [],
        fieldErrors: {
          name: ['Nama produk wajib diisi'],
          price: ['Nilai minimal adalah 1000'],
          'variants.0.name': ['Nama varian wajib diisi'],
          'variants.0.options.0.label': ['Label opsi varian wajib diisi'],
          'variants.0.options.0.priceModifier': ['Nilai minimal adalah 0'],
        },
      })
      const afterEnPlainParse = plainSchema.safeParse({ name: '' })
      expect(afterEnPlainParse.error?.issues[0]?.message).toBe(initialDefaultMessage)
      const validResult = await testAction({
        name: 'Kopi Tubruk',
        price: 15000,
        variants: [{ name: 'Ukuran', options: [{ label: 'Besar', priceModifier: 3000 }] }],
      })
      expect(validResult).toEqual({
        data: {
          locale: 'en',
          parsedInput: {
            name: 'Kopi Tubruk',
            price: 15000,
            variants: [{ name: 'Ukuran', options: [{ label: 'Besar', priceModifier: 3000 }] }],
          },
        },
      })
    })

    it('supports returnValidationErrors flattened into formErrors and fieldErrors', async () => {
      const slugSchema = z.object({
        slug: z.string().trim().min(1),
      })

      const checkSlugAction = publicActionClient
        .inputSchema(slugSchema)
        .action(async ({ parsedInput }) => {
          if (parsedInput.slug === 'admin') {
            returnValidationErrors(slugSchema, {
              _errors: ['Form rejected'],
              slug: { _errors: ['Reserved slug'] },
            })
          }
          return { slug: parsedInput.slug }
        })

      const result = await checkSlugAction({ slug: 'admin' })
      expect(result.data).toBeUndefined()
      expect(result.serverError).toBeUndefined()
      expect(result.validationErrors).toEqual({
        formErrors: ['Form rejected'],
        fieldErrors: {
          slug: ['Reserved slug'],
        },
      })
    })
  })

  describe('authActionClient', () => {
    it('fails closed with localized unauthorized error when session is missing', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())

      const protectedAction = authActionClient
        .inputSchema(z.object({ locale: z.enum(['id', 'en']).optional(), value: z.string() }))
        .action(async ({ ctx, parsedInput }) => ({
          userId: ctx.user.id,
          value: parsedInput.value,
        }))

      const idResult = await protectedAction({ value: 'hello' })
      expect(idResult).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })

      const enOverrideResult = await protectedAction({ locale: 'en', value: 'hello' })
      expect(enOverrideResult).toEqual({
        serverError: 'Your session has expired. Please sign in again.',
      })
    })

    it('attaches typed session, user, and locale for authenticated sessions', async () => {
      const merchantSession = createMerchantSession({
        email: 'owner@meracikweb.id',
        userId: 'user-auth-1',
      })
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(merchantSession)
      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )

      const protectedAction = authActionClient
        .inputSchema(z.object({ value: z.string() }))
        .action(async ({ ctx, parsedInput }) => ({
          email: ctx.user.email,
          locale: ctx.locale,
          sessionToken: ctx.session.session.token,
          userId: ctx.user.id,
          value: parsedInput.value,
        }))

      const result = await protectedAction({ value: 'ok' })
      expect(result).toEqual({
        data: {
          email: 'owner@meracikweb.id',
          locale: 'en',
          sessionToken: merchantSession.session.token,
          userId: 'user-auth-1',
          value: 'ok',
        },
      })
    })
  })

  describe('tenantActionClient', () => {
    const userAId = crypto.randomUUID()
    const userBId = crypto.randomUUID()
    let fixtureA: TestTenantFixture
    let fixtureB: TestTenantFixture

    beforeAll(async () => {
      fixtureA = await createTestTenant({ name: 'Safe Action Tenant A', userId: userAId })
      fixtureB = await createTestTenant({ name: 'Safe Action Tenant B', userId: userBId })
    })

    afterAll(async () => {
      await fixtureA?.cleanup()
      await fixtureB?.cleanup()
      await db.delete(user).where(inArray(user.id, [userAId, userBId]))
    })

    it('fails closed on unauthenticated and no_tenant states (missing or unowned activeOrganizationId)', async () => {
      const tenantScopedAction = tenantActionClient
        .inputSchema(z.object({ label: z.string() }))
        .action(async ({ ctx, parsedInput }) => ({
          label: parsedInput.label,
          tenantId: ctx.tenant.id,
        }))

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
      expect(await tenantScopedAction({ label: 'test' })).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: null,
          userId: userAId,
        }),
      )
      expect(await tenantScopedAction({ label: 'test' })).toEqual({
        serverError: 'Bisnis tidak ditemukan atau akses ditolak',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixtureB.tenantId,
          userId: userAId,
        }),
      )
      expect(await tenantScopedAction({ label: 'test' })).toEqual({
        serverError: 'Tenant not found or forbidden',
      })
    })

    it('provides typed session, user, tenant, tenants, and locale for owned active Tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixtureA.tenantId,
          userId: userAId,
        }),
      )
      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )

      const tenantScopedAction = tenantActionClient
        .inputSchema(z.object({ note: z.string() }))
        .action(async ({ ctx, parsedInput }) => ({
          activeOrgId: ctx.session.session.activeOrganizationId,
          locale: ctx.locale,
          note: parsedInput.note,
          tenantId: ctx.tenant.id,
          tenantsCount: ctx.tenants.length,
          tenantSlug: ctx.tenant.slug,
          userId: ctx.user.id,
        }))

      const result = await tenantScopedAction({ note: 'ready' })
      expect(result).toEqual({
        data: {
          activeOrgId: fixtureA.tenantId,
          locale: 'en',
          note: 'ready',
          tenantId: fixtureA.tenantId,
          tenantsCount: 1,
          tenantSlug: fixtureA.slug,
          userId: userAId,
        },
      })
    })
  })

  describe('handleServerError, PostgreSQL SQLSTATE mapping, and navigation re-throws', () => {
    const userId = crypto.randomUUID()
    let fixture: TestTenantFixture

    beforeAll(async () => {
      fixture = await createTestTenant({ name: 'PG Error Tenant', userId })
    })

    afterAll(async () => {
      await fixture?.cleanup()
      await db.delete(user).where(inArray(user.id, [userId]))
    })

    it('extractPgErrorInfo walks nested cause chains to extract code, constraint, and detail', () => {
      const pgCause = Object.assign(new Error('duplicate key'), {
        code: '23505',
        constraint: 'categories_organization_id_slug_idx',
        detail: 'Key (organization_id, slug)=(org, drinks) already exists.',
      })
      const wrapped = new Error('Drizzle wrapper', { cause: pgCause })

      expect(extractPgErrorInfo(wrapped)).toEqual({
        code: '23505',
        constraint: 'categories_organization_id_slug_idx',
        detail: 'Key (organization_id, slug)=(org, drinks) already exists.',
      })
      expect(extractPgErrorInfo(new Error('plain error'))).toEqual({})
      expect(extractPgErrorInfo(null)).toEqual({})
    })

    it('maps real PostgreSQL SQLSTATE 23505, 23503, and 22P02 errors into localized safe messages', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      const dbErrorAction = tenantActionClient
        .inputSchema(z.object({ scenario: z.enum(['duplicate', 'foreign_key', 'invalid_uuid']) }))
        .action(async ({ ctx, parsedInput }) => {
          if (parsedInput.scenario === 'duplicate') {
            await db.insert(categories).values({
              name: 'Minuman',
              organizationId: ctx.tenant.id,
              slug: 'minuman',
            })
            await db.insert(categories).values({
              name: 'Minuman Duplikat',
              organizationId: ctx.tenant.id,
              slug: 'minuman',
            })
          } else if (parsedInput.scenario === 'foreign_key') {
            await db.insert(products).values({
              name: 'Orphan Product',
              basePrice: 10000,
              categoryId: crypto.randomUUID(),
              organizationId: ctx.tenant.id,
            })
          } else {
            await db.select().from(categories).where(eq(categories.id, 'not-a-valid-uuid'))
          }
          return { ok: true }
        })

      const authSession = () =>
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId,
        })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(authSession())
      expect(await dbErrorAction({ scenario: 'duplicate' })).toEqual({
        serverError: 'Data duplikat sudah ada',
      })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(authSession())
      expect(await dbErrorAction({ scenario: 'foreign_key' })).toEqual({
        serverError: 'Referenced record not found',
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(authSession())
      expect(await dbErrorAction({ scenario: 'invalid_uuid' })).toEqual({
        serverError: 'Invalid identifier format',
      })
    })

    it('returns ActionServerError message verbatim and masks unexpected exceptions while logging', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const customErrorAction = publicActionClient.action(async () => {
        throw new ActionServerError('Custom localized failure')
      })
      expect(await customErrorAction()).toEqual({
        serverError: 'Custom localized failure',
      })

      const crashAction = publicActionClient.action(async () => {
        throw new Error('SECRET_DB_PASSWORD_LEAK')
      })

      const idCrash = await crashAction()
      expect(idCrash).toEqual({ serverError: 'Terjadi kesalahan' })

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enCrash = await crashAction()
      expect(enCrash).toEqual({ serverError: 'An error occurred' })
      expect(consoleSpy).toHaveBeenCalled()
    })

    it('re-throws Next.js redirect() and notFound() navigation errors unchanged', async () => {
      const redirectAction = publicActionClient.action(async () => {
        redirect('/dashboard')
      })

      await expect(redirectAction()).rejects.toMatchObject({
        digest: expect.stringContaining('NEXT_REDIRECT'),
      })

      const notFoundAction = publicActionClient.action(async () => {
        notFound()
      })

      await expect(notFoundAction()).rejects.toMatchObject({
        digest: expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK'),
      })
    })
  })
})
