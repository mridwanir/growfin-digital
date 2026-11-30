'use server'

import type { ActionResult, TenantSettings, UpdateTenantSettingsInput } from './types'
import type { OperatingHours } from '@/db/schema/storefront'
import type { Tenant } from '@/features/auth/server'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'

import { db } from '@/db'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import { resolveActiveTenantContext, tenants } from '@/features/auth/server'
import { normalizeWaNumber } from '@/features/storefront'
import {
  DEFAULT_LOCALE,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
  SUPPORTED_LOCALES,
} from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import { INDONESIAN_MOBILE_REGEX } from './constants'
import { getTenantSettings } from './queries'

import 'server-only'

export type { ActionResult, TenantSettings }

interface AuthenticatedUser {
  id: string
  name?: string | null
  email?: string | null
  [key: string]: unknown
}

interface AuthenticatedMerchant {
  tenant: Tenant
  tenantId: string
  user: AuthenticatedUser
  userId: string
}

async function resolveActionLocale(): Promise<AppLocale> {
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

async function resolveActiveStore(
  t: LocaleTranslator<'dashboard'>,
): Promise<{ data: AuthenticatedMerchant; success: true } | { error: string; success: false }> {
  const tenantContext = await resolveActiveTenantContext()
  if (tenantContext.status === 'unauthenticated') {
    return { error: t('errors.unauthorized'), success: false }
  }
  if (tenantContext.status === 'no_tenant') {
    return { error: t('errors.tenantNotFound'), success: false }
  }

  let requestedOrgId: string | null = tenantContext.session.session?.activeOrganizationId ?? null

  if (!requestedOrgId) {
    try {
      const cookieStore = await cookies()
      requestedOrgId =
        cookieStore.get('better-auth.active_organization_id')?.value ??
        cookieStore.get('__Secure-better-auth.active_organization_id')?.value ??
        null
    } catch {
      // Ignored outside request context
    }
  }

  if (requestedOrgId && tenantContext.currentTenant.id !== requestedOrgId) {
    return { error: t('errors.tenantNotFound'), success: false }
  }

  return {
    success: true,
    data: {
      tenant: tenantContext.currentTenant,
      tenantId: tenantContext.currentTenant.id,
      user: tenantContext.session.user,
      userId: tenantContext.session.user.id,
    },
  }
}

function validateInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
  rootT: LocaleTranslator,
  fieldMessages?: Record<string, string>,
):
  | { data: T; success: true }
  | { error: string; fieldErrors: Record<string, string[]>; success: false } {
  const parsed = schema.safeParse(input, {
    error: createZodErrorMap(rootT, fieldMessages ? { fieldMessages } : undefined),
  })
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? rootT('dashboard.errors.invalidInput'),
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      success: false,
    }
  }
  return { data: parsed.data, success: true }
}

interface PgErrorInfo {
  code?: string
  constraint?: string
  detail?: string
}

function readStringProperty(target: object, key: string): string | undefined {
  const value: unknown = Reflect.get(target, key)
  return typeof value === 'string' ? value : undefined
}

function extractPgErrorInfo(error: unknown): PgErrorInfo {
  let current: unknown = error
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    const code = readStringProperty(current, 'code')
    if (code !== undefined) {
      return {
        code,
        constraint: readStringProperty(current, 'constraint'),
        detail: readStringProperty(current, 'detail'),
      }
    }
    current = Reflect.get(current, 'cause')
  }
  return {}
}

function handleDashboardActionError<T>(
  actionName: string,
  error: unknown,
  fallbackMessage: string,
  t: LocaleTranslator<'dashboard'>,
): ActionResult<T> {
  console.error(`[DashboardAction:${actionName}]`, error)

  const pgError = extractPgErrorInfo(error)

  if (pgError.code === '23505') {
    return { error: t('errors.duplicateRecord'), success: false }
  }

  if (pgError.code === '23503') {
    return { error: t('errors.referencedRecordNotFound'), success: false }
  }

  if (pgError.code === '22P02') {
    return { error: t('errors.invalidIdentifier'), success: false }
  }

  return { error: fallbackMessage, success: false }
}

/**
 * Executes a targeted row-level update on basic business details without clobbering catalog data or
 * unrelated visual content.
 */
export async function updateTenantSettings(
  tenantId: string,
  userId: string,
  input: UpdateTenantSettingsInput,
) {
  const current = await getTenantSettings(tenantId, userId)
  if (!current) return null

  const updatedOperatingHours: OperatingHours = input.operatingHours
    ? {
        ...(current.operatingHours || {}),
        ...input.operatingHours,
      }
    : current.operatingHours || {}

  const [updated] = await db
    .update(tenants)
    .set({
      name: input.name !== undefined ? input.name : current.name,
      address: input.address !== undefined ? input.address : current.address,
      businessType: input.businessType !== undefined ? input.businessType : current.businessType,
      category: input.category !== undefined ? input.category : current.category,
      city: input.city !== undefined ? input.city : current.city,
      operatingHours: updatedOperatingHours,
      phone: input.phone !== undefined ? input.phone : current.phone,
      updatedAt: new Date(),
      defaultLocale:
        input.defaultLocale !== undefined ? input.defaultLocale : current.defaultLocale,
      transactionIntent:
        input.transactionIntent !== undefined ? input.transactionIntent : current.transactionIntent,
    })
    .where(eq(tenants.id, tenantId))
    .returning()
  return updated ?? null
}

const dailyScheduleSchema = z.object({
  close: z.string(),
  closed: z.boolean().optional(),
  day: z.string(),
  open: z.string(),
})

const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().nullable().optional(),
  businessType: z.enum(BUSINESS_TYPES).nullable().optional(),
  category: z.string().trim().min(1).max(120).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  defaultLocale: z.enum(SUPPORTED_LOCALES).optional(),
  transactionIntent: z.enum(TRANSACTION_INTENTS).optional(),
  operatingHours: z
    .object({
      closeTime: z.string().optional(),
      isOpen: z.boolean().optional(),
      openTime: z.string().optional(),
      raw: z.string().optional(),
      schedules: z.array(dailyScheduleSchema).optional(),
    })
    .optional(),
  phone: z
    .string()
    .nullable()
    .optional()
    .transform(value => {
      if (value === undefined) return undefined
      if (value === null) return null
      const trimmed = value.trim()
      if (!trimmed) return null
      return normalizeWaNumber(trimmed)
    })
    .refine(value => value === undefined || value === null || INDONESIAN_MOBILE_REGEX.test(value), {
      params: { i18nKey: 'dashboard.errors.invalidPhone' },
    }),
})

export async function updateTenantSettingsAction(
  input: unknown,
): Promise<ActionResult<TenantSettings>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(updateSettingsSchema, input, rootT)
    if (!validation.success) {
      return validation
    }

    const updated = await updateTenantSettings(
      auth.data.tenantId,
      auth.data.userId,
      validation.data,
    )
    if (!updated) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/settings')
    revalidatePath(`/site/${updated.slug}`)
    revalidatePath(`/preview/${updated.slug}`)
    if (updated.customDomain) {
      revalidatePath(`/site/${updated.customDomain}`)
    }
    return { data: updated, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'updateTenantSettingsAction',
      error,
      t('errors.updateSettingsFailed'),
      t,
    )
  }
}
