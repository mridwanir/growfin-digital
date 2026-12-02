'use server'

import type { TenantSettings } from './types'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import { INDONESIAN_MOBILE_REGEX, normalizeWaNumber } from '@/features/storefront'
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  ActionTenantError,
  localizeSchema,
  resolveActionLocale,
  tenantActionClient,
} from '@/lib/safe-action'

import { updateTenantSettings } from './mutations'

import 'server-only'

export type { TenantSettings }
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

export const updateTenantSettingsAction = tenantActionClient
  .inputSchema(async () =>
    localizeSchema(updateSettingsSchema, createLocaleTranslator(await resolveActionLocale())),
  )
  .action(async ({ ctx, parsedInput }): Promise<TenantSettings> => {
    const updated = await updateTenantSettings(ctx.tenant.id, ctx.user.id, parsedInput)
    if (!updated) {
      throw new ActionTenantError()
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/settings')
    revalidatePath(`/site/${updated.slug}`)
    revalidatePath(`/preview/${updated.slug}`)
    if (updated.customDomain) {
      revalidatePath(`/site/${updated.customDomain}`)
    }
    return updated
  })
