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

import { revalidatePath } from 'next/cache'

import { db } from '@/db'
import { member, organization } from '@/db/schema/auth'
import { storefrontConfigs } from '@/db/schema/storefront'
import {
  buildDefaultStorefrontConfigs,
  generateStorefrontSeed,
  insertCatalogSeedForTenant,
} from '@/features/generator/server'
import { normalizeWaNumber } from '@/features/storefront'
import { setActiveTenantForSession } from '@/lib/auth/server'
import {
  getDefaultIntentForCategory,
  resolveBusinessTypeForCategory,
} from '@/lib/config/business-types'
import { isReservedSlug } from '@/lib/config/routing'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  ActionAuthError,
  ActionServerError,
  ActionTenantError,
  authActionClient,
  extractPgErrorInfo,
  isNavigationError,
  localizeSchema,
  resolveActionLocale,
  returnValidationErrors,
} from '@/lib/safe-action'

import { createStoreOnboardingSchema, ONBOARDING_FIELD_MESSAGES } from './schemas'
import { isTenantSlugTaken } from './server'

import 'server-only'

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

export const createStoreOnboardingAction = authActionClient
  .inputSchema(async (_prevSchema, { clientInput }) => {
    const overrideLocale =
      clientInput !== null && typeof clientInput === 'object' && 'locale' in clientInput
        ? clientInput.locale
        : undefined
    const activeLocale = await resolveActionLocale(overrideLocale)
    return localizeSchema(
      createStoreOnboardingSchema,
      createLocaleTranslator(activeLocale, 'auth'),
      ONBOARDING_FIELD_MESSAGES,
    )
  })
  .action(async ({ ctx, parsedInput }): Promise<CreateStoreOnboardingData> => {
    const activeLocale = ctx.locale
    const t = createLocaleTranslator(activeLocale, 'auth')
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
    } = parsedInput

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
      returnValidationErrors(createStoreOnboardingSchema, {
        slug: { _errors: [t('onboarding.errors.reservedSlug')] },
      })
    }

    // Validate slug uniqueness before calling OpenAI
    if (await isTenantSlugTaken(normalizedSlug)) {
      returnValidationErrors(createStoreOnboardingSchema, {
        slug: { _errors: [t('onboarding.errors.slugTaken')] },
      })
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
            operatingHours: operatingHours ?? {},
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
          userId: ctx.user.id,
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

      // Persist activeOrganizationId via Better Auth session
      await setActiveTenantForSession(ctx.session, createdOrg.id)

      try {
        revalidatePath('/dashboard')
      } catch {
        // Ignored outside Next.js request context
      }

      return {
        aiSeedSucceeded: Boolean(seed),
        organization: createdOrg,
        organizationId: createdOrg.id,
        redirectUrl: '/dashboard',
        slug: createdOrg.slug,
        tenant: createdOrg,
        tenantId: createdOrg.id,
      }
    } catch (err) {
      const pgError = extractPgErrorInfo(err)
      if (pgError.code === '23505') {
        const constraintLower = pgError.constraint?.toLowerCase() ?? ''
        const detailLower = pgError.detail?.toLowerCase() ?? ''
        if (constraintLower.includes('slug') || detailLower.includes('slug')) {
          console.error('Failed to create store onboarding (slug conflict):', err)
          returnValidationErrors(createStoreOnboardingSchema, {
            slug: { _errors: [t('onboarding.errors.slugTaken')] },
          })
        }
        throw err
      }
      if (
        isNavigationError(err) ||
        err instanceof ActionAuthError ||
        err instanceof ActionTenantError ||
        err instanceof ActionServerError ||
        pgError.code === '23503' ||
        pgError.code === '22P02'
      ) {
        throw err
      }
      console.error('Failed to create store onboarding:', err)
      throw new ActionServerError(t('onboarding.errors.createFailed'))
    }
  })
