'use server'

import type { CreateStoreOnboardingInput } from './schemas'
import type { Tenant } from './types'
import type { GeneratedSeed } from '@/features/generator/server'

import { revalidatePath, updateTag } from 'next/cache'
import { z } from 'zod'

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
import { resolveDefaultTimeZoneForLocation } from '@/lib/i18n/timezone'
import {
  ActionAuthError,
  ActionServerError,
  ActionTenantError,
  authActionClient,
  extractPgErrorInfo,
  flattenNestedValidationErrors,
  isNavigationError,
  resolveActionLocale,
  returnValidationErrors,
} from '@/lib/safe-action'

import { buildCreateStoreOnboardingSchema } from './schemas'
import { getMerchantTenants, isTenantSlugTaken } from './server'

import 'server-only'

export type { CreateStoreOnboardingInput }

const slugValidationErrorSchema = z.object({ slug: z.string() })

export type CreateStoreOnboardingData =
  | {
      message: string
      outcome: 'already_has_tenant'
    }
  | {
      aiSeedSucceeded: boolean
      outcome: 'created'
      redirectUrl: string
      slug: string
      tenant: Tenant
      tenantId: string
    }

async function generateOnboardingSeedSafely(params: {
  address: string | null
  businessName: string
  businessType: CreateStoreOnboardingInput['businessType']
  category: string
  city: string | null
  contentLanguage: 'en' | 'id'
  primaryType: string | null
  slug: string
  transactionIntent: NonNullable<CreateStoreOnboardingInput['transactionIntent']>
}): Promise<GeneratedSeed | null> {
  try {
    return await generateStorefrontSeed({
      address: params.address,
      businessName: params.businessName,
      businessType: params.businessType ?? null,
      category: params.category,
      city: params.city,
      contentLanguage: params.contentLanguage,
      primaryType: params.primaryType,
      transactionIntent: params.transactionIntent,
    })
  } catch (seedError) {
    console.error('Failed to generate AI storefront seed during onboarding:', {
      category: params.category,
      error: seedError instanceof Error ? seedError.message : String(seedError),
      locale: params.contentLanguage,
      slug: params.slug,
    })
    return null
  }
}
export const createStoreOnboardingAction = authActionClient
  .inputSchema(
    async (_prevSchema, { clientInput }) => {
      const overrideLocale =
        clientInput !== null && typeof clientInput === 'object' && 'locale' in clientInput
          ? clientInput.locale
          : undefined
      const activeLocale = await resolveActionLocale(overrideLocale)
      return buildCreateStoreOnboardingSchema(
        createLocaleTranslator(activeLocale, 'auth'),
        createLocaleTranslator(activeLocale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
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
      timeZone,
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
    const resolvedTimeZone =
      timeZone ??
      resolveDefaultTimeZoneForLocation({
        address: normalizedAddress,
        city: normalizedCity,
      })
    const resolvedIntent = transactionIntent ?? getDefaultIntentForCategory(category)

    const existingTenants = await getMerchantTenants(ctx.user.id)
    if (existingTenants.length > 0) {
      return {
        message: t('onboarding.errors.alreadyHasTenant'),
        outcome: 'already_has_tenant',
      }
    }

    if (isReservedSlug(normalizedSlug)) {
      returnValidationErrors(slugValidationErrorSchema, {
        slug: { _errors: [t('onboarding.errors.reservedSlug')] },
      })
    }

    // Validate slug uniqueness before calling OpenAI
    if (await isTenantSlugTaken(normalizedSlug)) {
      returnValidationErrors(slugValidationErrorSchema, {
        slug: { _errors: [t('onboarding.errors.slugTaken')] },
      })
    }

    // 4. Generate AI storefront seed outside any DB transaction
    const seed = await generateOnboardingSeedSafely({
      address: normalizedAddress,
      businessName: name,
      businessType: resolvedBusinessType,
      category,
      city: normalizedCity,
      contentLanguage: resolvedLocale,
      primaryType: googlePlaceTypes?.primaryType ?? null,
      slug: normalizedSlug,
      transactionIntent: resolvedIntent,
    })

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
            packageTier: 'trial',
            phone: normalizedPhone,
            siteActiveUntil: null,
            slug: normalizedSlug,
            status: 'draft',
            timeZone: resolvedTimeZone,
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
            blocks: cfg.blocks,
            organizationId: newOrg.id,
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
        revalidatePath('/onboarding/preview')
        revalidatePath(`/preview/${createdOrg.slug}`)
        updateTag(`storefront-${createdOrg.slug}`)
      } catch {
        // Ignored outside Next.js request context
      }

      return {
        aiSeedSucceeded: Boolean(seed),
        outcome: 'created',
        redirectUrl: '/onboarding/preview',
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
          returnValidationErrors(slugValidationErrorSchema, {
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
