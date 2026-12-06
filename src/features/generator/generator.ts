import type { GeneratedSeed } from './schema'
import type { Tenant } from '@/db/schema/auth'

import { z } from 'zod'

import { getTenantCatalogCounts } from '@/features/catalog/server'
import { OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import { env } from '@/lib/env'
import { HttpTimeoutError } from '@/lib/http/client'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { generateStorefrontSeed } from './openai'
import { seedExistingTenantCatalog } from './persistence'
import { generateRequestSchema } from './schema'

import 'server-only'

export type GenerateTenantCatalogResult =
  | {
      categoriesCount: number
      previewUrl: string
      productsCount: number
      slug: string
      storefrontUpdated: boolean
      success: true
      tenantId: string
    }
  | {
      error: string
      fieldErrors?: Record<string, string[] | undefined>
      status: number
      success: false
    }

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof HttpTimeoutError ||
    (error instanceof Error &&
      (error.name === 'TimeoutError' ||
        error.name === 'AbortError' ||
        error.message.toLowerCase().includes('timed out')))
  )
}

export async function generateCatalogForTenant(
  tenant: Tenant,
  input: unknown,
): Promise<GenerateTenantCatalogResult> {
  const validationResult = generateRequestSchema.safeParse(input)
  if (!validationResult.success) {
    const firstIssue = validationResult.error.issues[0]
    return {
      error: firstIssue?.message || 'Invalid input parameters',
      fieldErrors: z.flattenError(validationResult.error).fieldErrors,
      status: 400,
      success: false,
    }
  }

  const validatedInput = validationResult.data
  const catalogCounts = await getTenantCatalogCounts(tenant.id)
  if (catalogCounts.productCount > 0 && validatedInput.replaceEmptyOnly !== false) {
    return {
      error: 'Tenant catalog already has products. Confirm regeneration before replacing.',
      status: 409,
      success: false,
    }
  }

  const contentLanguage =
    validatedInput.contentLanguage ?? resolveSupportedLocale(tenant.defaultLocale)

  let seed: GeneratedSeed
  try {
    seed = await generateStorefrontSeed({
      address: tenant.address,
      businessName: tenant.name,
      businessType: tenant.businessType,
      category: tenant.category ?? OTHER_BUSINESS_CATEGORY,
      city: tenant.city,
      contentLanguage,
      primaryType: tenant.googlePlaceTypes?.primaryType ?? null,
      transactionIntent: tenant.transactionIntent,
    })
  } catch (error) {
    console.error('AI catalog generation failed:', {
      error: error instanceof Error ? error.message : String(error),
      tenantId: tenant.id,
    })
    if (isTimeoutError(error)) {
      return {
        error: 'AI storefront generation timed out. Please try again.',
        status: 504,
        success: false,
      }
    }
    return {
      error: 'AI storefront generation failed. Please try again.',
      status: 502,
      success: false,
    }
  }

  const seeded = await seedExistingTenantCatalog({
    seed,
    tenantId: tenant.id,
  })

  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN
  const protocol = baseDomain.includes('localhost') ? 'http' : 'https'
  const previewUrl = `${protocol}://${tenant.slug}.${baseDomain}`

  return {
    categoriesCount: seeded.categories.length,
    previewUrl,
    productsCount: seeded.products.length,
    slug: tenant.slug,
    storefrontUpdated: seeded.storefrontUpdated,
    success: true,
    tenantId: tenant.id,
  }
}
