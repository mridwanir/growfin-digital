'use server'

import type { Tenant } from './types'
import type {
  BusinessType,
  GooglePlaceTypesPayload,
  OperatingHours,
  TransactionIntent,
} from '@/db/schema/auth'
import type { GeneratedSeed } from '@/features/generator/server'
import type { AppLocale } from '@/lib/i18n/locales'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'

import { db } from '@/db'
import { member, organization, session as sessionTable } from '@/db/schema/auth'
import { storefrontConfigs } from '@/db/schema/storefront'
import {
  buildDefaultStorefrontConfigs,
  generateStorefrontSeed,
  insertCatalogSeedForTenant,
} from '@/features/generator/server'
import { normalizeWaNumber } from '@/features/storefront'
import { auth, getSessionCookieDomain } from '@/lib/auth/server'
import {
  getDefaultIntentForCategory,
  resolveBusinessTypeForCategory,
} from '@/lib/config/business-types'
import { isReservedSlug } from '@/lib/config/routing'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
} from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import { createStoreOnboardingSchema, ONBOARDING_FIELD_MESSAGES } from './schemas'

import 'server-only'

export type ActionResult<T> =
  | { data: T; redirect?: string; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

export interface CreateStoreOnboardingInput {
  address?: string | null
  businessType?: BusinessType | null
  category: string
  city?: string | null
  googleMapsUrl?: string | null
  googlePlaceId?: string | null
  googlePlaceTypes?: GooglePlaceTypesPayload | null
  locale?: AppLocale
  name: string
  operatingHours?: OperatingHours | null
  phone: string
  slug: string
  transactionIntent?: TransactionIntent
}

export interface CreateStoreOnboardingData {
  aiSeedSucceeded: boolean
  organization?: Tenant
  organizationId: string
  redirectUrl: string
  slug: string
  tenant: Tenant
  tenantId: string
}

async function resolveOnboardingActionLocale(input: unknown): Promise<AppLocale> {
  if (input && typeof input === 'object' && 'locale' in input && isSupportedLocale(input.locale)) {
    return input.locale
  }
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

export async function createStoreOnboardingAction(
  input: unknown,
  customHeaders?: Headers,
): Promise<ActionResult<CreateStoreOnboardingData>> {
  const activeLocale = await resolveOnboardingActionLocale(input)
  const t = createLocaleTranslator(activeLocale, 'auth')

  // 1. Verify merchant authentication
  const { data: session } = await auth.getSession(customHeaders)
  if (!session?.user?.id) {
    return { error: t('onboarding.errors.unauthorized'), success: false }
  }

  // 2. Validate input fields with Zod
  const parsed = createStoreOnboardingSchema.safeParse(input, {
    error: createZodErrorMap(t, { fieldMessages: ONBOARDING_FIELD_MESSAGES }),
  })
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>
    return {
      error: parsed.error.issues[0]?.message ?? t('onboarding.errors.validationFailed'),
      fieldErrors,
      success: false,
    }
  }

  const {
    address,
    businessType,
    category,
    city,
    googleMapsUrl,
    googlePlaceId,
    googlePlaceTypes,
    locale,
    name,
    operatingHours,
    phone,
    slug,
    transactionIntent,
  } = parsed.data

  const normalizedSlug = slug.toLowerCase()
  const resolvedLocale = locale ?? activeLocale
  const normalizedPhone = normalizeWaNumber(phone)
  const normalizedAddress = address || null
  const normalizedCity = city || null
  const normalizedGooglePlaceId = googlePlaceId || null
  const normalizedGoogleMapsUrl = googleMapsUrl || null
  const resolvedBusinessType =
    businessType !== undefined ? businessType : resolveBusinessTypeForCategory(category)
  const resolvedIntent = transactionIntent ?? getDefaultIntentForCategory(category)

  if (isReservedSlug(normalizedSlug)) {
    const reservedSlugError = t('onboarding.errors.reservedSlug')
    return {
      error: reservedSlugError,
      success: false,
      fieldErrors: {
        slug: [reservedSlugError],
      },
    }
  }

  // 3. Validate slug uniqueness before calling OpenAI
  const [existingOrg] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, normalizedSlug))
    .limit(1)

  if (existingOrg) {
    const slugTakenError = t('onboarding.errors.slugTaken')
    return {
      error: slugTakenError,
      success: false,
      fieldErrors: {
        slug: [slugTakenError],
      },
    }
  }

  // 4. Generate AI storefront seed outside any DB transaction
  let seed: GeneratedSeed | null = null
  try {
    seed = await generateStorefrontSeed({
      address: normalizedAddress,
      businessName: name,
      businessType: resolvedBusinessType,
      category,
      city: normalizedCity,
      contentLanguage: resolvedLocale,
      primaryType: googlePlaceTypes?.primaryType ?? null,
      transactionIntent: resolvedIntent,
    })
  } catch (seedError) {
    console.error('Failed to generate AI storefront seed during onboarding:', {
      category,
      error: seedError instanceof Error ? seedError.message : String(seedError),
      locale: resolvedLocale,
      slug: normalizedSlug,
    })
    seed = null
  }

  try {
    // 5. Commit organization, owner member, Roast Craft storefront configs, and AI catalog atomically
    const createdOrg = await db.transaction(async tx => {
      const [newOrg] = await tx
        .insert(organization)
        .values({
          name,
          address: normalizedAddress,
          businessType: resolvedBusinessType,
          category,
          city: normalizedCity,
          defaultLocale: resolvedLocale,
          googleMapsUrl: normalizedGoogleMapsUrl,
          googlePlaceId: normalizedGooglePlaceId,
          googlePlaceTypes: googlePlaceTypes ?? null,
          operatingHours: (operatingHours as OperatingHours | null | undefined) ?? {},
          packageTier: null,
          phone: normalizedPhone,
          siteActiveUntil: null,
          slug: normalizedSlug,
          status: 'draft',
          transactionIntent: resolvedIntent,
        })
        .returning()

      await tx.insert(member).values({
        organizationId: newOrg.id,
        role: 'owner',
        userId: session.user.id,
      })

      const defaultConfigs = buildDefaultStorefrontConfigs(
        seed
          ? {
              heroSubtitle: seed.heroSubtitle,
              heroTitle: seed.heroTitle,
              tagline: seed.tagline,
            }
          : undefined,
      )

      await tx.insert(storefrontConfigs).values(
        defaultConfigs.map(cfg => ({
          organizationId: newOrg.id,
          sections: cfg.sections,
          status: cfg.status,
          theme: cfg.theme,
        })),
      )

      if (seed !== null) {
        await insertCatalogSeedForTenant(tx, newOrg.id, seed)
      }

      return newOrg
    })

    // 6. Update session record's activeOrganizationId in database
    if (session.session?.token) {
      await db
        .update(sessionTable)
        .set({
          activeOrganizationId: createdOrg.id,
          updatedAt: new Date(),
        })
        .where(eq(sessionTable.token, session.session.token))
    } else if (session.session?.id) {
      await db
        .update(sessionTable)
        .set({
          activeOrganizationId: createdOrg.id,
          updatedAt: new Date(),
        })
        .where(eq(sessionTable.id, session.session.id))
    }

    // 7. Set active organization cookie
    try {
      const cookieStore = await cookies()
      const cookieDomain = getSessionCookieDomain()
      const isProd = process.env.NODE_ENV === 'production'

      cookieStore.set('better-auth.active_organization_id', createdOrg.id, {
        domain: cookieDomain,
        httpOnly: true,
        maxAge: 60 * 60 * 24 * 7,
        path: '/',
        sameSite: 'lax',
        secure: isProd,
      })
    } catch {
      // Ignored outside Next.js request context
    }

    try {
      revalidatePath('/dashboard')
    } catch {
      // Ignored outside Next.js request context
    }

    return {
      redirect: '/dashboard',
      success: true,
      data: {
        aiSeedSucceeded: Boolean(seed),
        organization: createdOrg,
        organizationId: createdOrg.id,
        redirectUrl: '/dashboard',
        slug: createdOrg.slug,
        tenant: createdOrg,
        tenantId: createdOrg.id,
      },
    }
  } catch (err) {
    console.error('Failed to create store onboarding:', err)
    return {
      error: t('onboarding.errors.createFailed'),
      success: false,
    }
  }
}
