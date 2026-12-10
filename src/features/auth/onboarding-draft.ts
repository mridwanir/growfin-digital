import type { CreateStoreOnboardingInput } from './schemas'
import type { RegisterablePlan } from './utils'
import type { PlacesLookupWarning, VerifiedBusinessProfile } from '@/features/generator'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { useSyncExternalStore } from 'react'
import { z } from 'zod'

import { SELF_SERVE_TIERS } from '@/features/billing'
import { googlePlaceTypesSchema } from '@/lib/schemas/auth-place-types'
import { operatingHoursSchema } from '@/lib/schemas/operating-hours'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/lib/schemas/tenant'
import { indonesianTimeZoneSchema } from '@/lib/schemas/timezone'

import { buildCreateStoreOnboardingSchema } from './schemas'
import { sanitizePlanHint } from './utils'

export const ONBOARDING_DRAFT_STORAGE_KEY = 'meracik_onboarding_draft'
export const SELECTED_PLAN_STORAGE_KEY = 'meracik_selected_plan'

const PLACES_LOOKUP_WARNING_CODES = [
  'MOVED_PLACE',
  'CLOSED_PERMANENTLY',
  'CLOSED_TEMPORARILY',
  'UNCLASSIFIED_NON_MERCHANT',
  'LANDLINE_PHONE_DETECTED',
] as const

const placesLookupWarningSchema = z.object({
  code: z.enum(PLACES_LOOKUP_WARNING_CODES),
  detail: z.string().optional(),
  message: z.string(),
})

const googleBusinessStatusSchema: z.ZodType<VerifiedBusinessProfile['businessStatus']> = z
  .string()
  .nullable()
  .transform((value): VerifiedBusinessProfile['businessStatus'] => value)

const verifiedBusinessProfileSchema = z.object({
  name: z.string(),
  address: z.string().nullable(),
  businessStatus: googleBusinessStatusSchema,
  city: z.string().nullable(),
  googleMapsUrl: z.string().nullable(),
  googlePlaceId: z.string(),
  googlePlaceTypes: googlePlaceTypesSchema,
  landlineNotice: z.string().nullable(),
  localMobileInput: z.string(),
  mobilePhone: z.string(),
  movedFromPlaceId: z.string().optional(),
  movedPlaceId: z.string().nullable(),
  operatingHours: operatingHoursSchema.optional(),
  primaryTypeDisplayName: z.string().nullable(),
  timeZone: indonesianTimeZoneSchema.optional(),
  classification: z.object({
    businessType: z.enum(BUSINESS_TYPES).nullable(),
    category: z.string().nullable(),
    isUnclassifiedNonMerchant: z.boolean(),
    matchedType: z.string().nullable(),
    status: z.enum(['matched', 'fallback', 'unclassified_non_merchant']),
    transactionIntent: z.enum(TRANSACTION_INTENTS),
  }),
})

export interface OnboardingDraft {
  entryMode: 'manual' | 'maps' | null
  importedProfile: VerifiedBusinessProfile | null
  isIntentManuallyEdited: boolean
  isSlugManuallyEdited: boolean
  landlineNotice: string | null
  lookupWarnings: PlacesLookupWarning[]
  movedFromPlaceId: string | null
  payload: CreateStoreOnboardingInput
  pendingAutoSubmit: boolean
  planHint: RegisterablePlan | null
  step2Notices?: string[]
  version: 1
}

export function buildOnboardingDraftSchema(
  tAuth: LocaleTranslator<'auth'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    entryMode: z.enum(['manual', 'maps']).nullable(),
    importedProfile: verifiedBusinessProfileSchema.nullable(),
    isIntentManuallyEdited: z.boolean(),
    isSlugManuallyEdited: z.boolean(),
    landlineNotice: z.string().nullable(),
    lookupWarnings: z.array(placesLookupWarningSchema),
    movedFromPlaceId: z.string().nullable(),
    payload: buildCreateStoreOnboardingSchema(tAuth, tCommon),
    pendingAutoSubmit: z.boolean(),
    planHint: z.enum(SELF_SERVE_TIERS).nullable(),
    step2Notices: z.array(z.string()).optional(),
    version: z.literal(1),
  })
}

export function persistSelectedPlan(plan: RegisterablePlan | null): void {
  if (!plan || typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, plan)
  } catch {
    // Ignore unavailable storage
  }
  try {
    document.cookie = `${SELECTED_PLAN_STORAGE_KEY}=${plan}; Path=/; Max-Age=3600; SameSite=Lax`
  } catch {
    // Ignore cookie errors
  }
}

export function clearSelectedPlan(): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.removeItem(SELECTED_PLAN_STORAGE_KEY)
  } catch {
    // Ignore unavailable storage
  }
  try {
    document.cookie = `${SELECTED_PLAN_STORAGE_KEY}=; Path=/; Max-Age=0; SameSite=Lax`
  } catch {
    // Ignore cookie errors
  }
}
function subscribeNoop() {
  return () => {}
}

export function readSelectedPlan(): RegisterablePlan | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return sanitizePlanHint(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY))
  } catch {
    return null
  }
}

export function useSelectedPlan(): RegisterablePlan | null {
  return useSyncExternalStore(subscribeNoop, readSelectedPlan, () => null)
}
export function clearOnboardingDraft(): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.removeItem(ONBOARDING_DRAFT_STORAGE_KEY)
  } catch {
    // Ignore unavailable storage
  }
}

export function writeOnboardingDraft(draft: OnboardingDraft): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.setItem(ONBOARDING_DRAFT_STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Ignore unavailable storage
  }
}

export function readOnboardingDraft(
  tAuth: LocaleTranslator<'auth'>,
  tCommon: LocaleTranslator<'common'>,
): OnboardingDraft | null {
  if (typeof window === 'undefined') {
    return null
  }

  let raw: string | null = null
  try {
    raw = window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)
  } catch {
    return null
  }

  if (!raw) {
    return null
  }

  try {
    const parsedJson: unknown = JSON.parse(raw)
    const schema = buildOnboardingDraftSchema(tAuth, tCommon)
    const result = schema.safeParse(parsedJson)
    if (!result.success) {
      clearOnboardingDraft()
      return null
    }
    return result.data
  } catch {
    clearOnboardingDraft()
    return null
  }
}

export function markOnboardingDraftPendingAutoSubmit(
  pendingAutoSubmit: boolean,
  tAuth: LocaleTranslator<'auth'>,
  tCommon: LocaleTranslator<'common'>,
): void {
  const draft = readOnboardingDraft(tAuth, tCommon)
  if (!draft) {
    return
  }
  writeOnboardingDraft({
    ...draft,
    pendingAutoSubmit,
  })
}
