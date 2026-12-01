import type { BusinessType, TransactionIntent } from '@/db/schema/auth'

import { z } from 'zod'

import { isIndonesianMobileNumber } from '@/features/storefront'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales'

export const BUSINESS_TYPE_VALUES = [
  'fnb',
  'beauty_wellness',
  'services',
  'hospitality',
  'retail',
] as const satisfies readonly BusinessType[]

export const TRANSACTION_INTENT_VALUES = [
  'direct_order',
  'appointment_booking',
  'inquiry_quote',
  'reservation',
] as const satisfies readonly TransactionIntent[]

export const googlePlaceTypesSchema = z.object({
  primaryType: z.string().trim().min(1).optional(),
  types: z.array(z.string().trim().min(1)),
})

export const dailyScheduleSchema = z.object({
  close: z.string().trim(),
  closed: z.boolean().optional(),
  day: z.string().trim().min(1).optional(),
  isOpen: z.boolean().optional(),
  open: z.string().trim(),
})

export const operatingHoursSchema = z.object({
  closeTime: z.string().trim().optional(),
  friday: dailyScheduleSchema.optional(),
  isOpen: z.boolean().optional(),
  monday: dailyScheduleSchema.optional(),
  openTime: z.string().trim().optional(),
  raw: z.string().trim().optional(),
  saturday: dailyScheduleSchema.optional(),
  schedules: z.array(dailyScheduleSchema).optional(),
  sunday: dailyScheduleSchema.optional(),
  thursday: dailyScheduleSchema.optional(),
  tuesday: dailyScheduleSchema.optional(),
  wednesday: dailyScheduleSchema.optional(),
})

export const createStoreOnboardingSchema = z.object({
  name: z.string().trim().min(1).max(100),
  address: z.string().trim().max(500).nullable().optional(),
  businessType: z.enum(BUSINESS_TYPE_VALUES).nullable().optional(),
  category: z.string().trim().min(1),
  city: z.string().trim().max(100).nullable().optional(),
  googlePlaceId: z.string().trim().max(255).nullable().optional(),
  googlePlaceTypes: googlePlaceTypesSchema.nullable().optional(),
  locale: z.enum(SUPPORTED_LOCALES).optional(),
  operatingHours: operatingHoursSchema.nullable().optional(),
  slug: z.string().trim().min(1).max(50).regex(TENANT_SLUG_REGEX),
  transactionIntent: z.enum(TRANSACTION_INTENT_VALUES).optional(),
  googleMapsUrl: z
    .string()
    .trim()
    .refine(value => value === '' || z.url().safeParse(value).success, {
      params: { i18nKey: 'onboarding.validation.googleMapsUrlInvalid' },
    })
    .nullable()
    .optional(),
  phone: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .superRefine((value, ctx) => {
      if (value.length > 0 && !isIndonesianMobileNumber(value)) {
        ctx.addIssue({
          code: 'custom',
          params: { i18nKey: 'onboarding.validation.phoneInvalid' },
        })
      }
    }),
})

export const ONBOARDING_FIELD_MESSAGES: Record<string, string> = {
  name: 'onboarding.validation.nameRequired',
  category: 'onboarding.validation.categoryRequired',
  'name.too_big': 'onboarding.validation.nameMax',
  'name.too_small': 'onboarding.validation.nameRequired',
  phone: 'onboarding.validation.phoneRequired',
  'phone.too_big': 'onboarding.validation.phoneMax',
  'phone.too_small': 'onboarding.validation.phoneRequired',
  slug: 'onboarding.validation.slugRequired',
  'slug.invalid_format': 'onboarding.validation.slugInvalid',
  'slug.too_big': 'onboarding.validation.slugMax',
  'slug.too_small': 'onboarding.validation.slugRequired',
}
