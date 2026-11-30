import type { GeneratedWebsiteData } from './schema'

import { OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import { env } from '@/lib/env'

import { generateStorefrontSeed } from './openai'
import { persistGeneratedWebsite } from './persistence'
import { generateInputSchema } from './schema'

import 'server-only'

export type GenerateWebsiteDraftResult =
  | {
      previewUrl: string
      slug: string
      success: true
      tenant: {
        id: string
        name: string
        category: string | null
        slug: string
        status: string
      }
    }
  | {
      error: string
      fieldErrors?: Record<string, string[] | undefined>
      status: number
      success: false
    }

export async function generateStorefrontDraft(input: unknown): Promise<GenerateWebsiteDraftResult> {
  const validationResult = generateInputSchema.safeParse(input)
  if (!validationResult.success) {
    const firstIssue = validationResult.error.issues[0]
    return {
      error: firstIssue?.message || 'Invalid input parameters',
      fieldErrors: validationResult.error.flatten().fieldErrors,
      status: 400,
      success: false,
    }
  }

  const validatedInput = validationResult.data
  const seed = await generateStorefrontSeed({
    businessName: validatedInput.name,
    businessType: null,
    category: OTHER_BUSINESS_CATEGORY,
    contentLanguage: 'id',
    transactionIntent: 'direct_order',
  })

  const generatedData: GeneratedWebsiteData = {
    business: {
      name: validatedInput.name,
      address: '',
      category: OTHER_BUSINESS_CATEGORY,
      city: '',
      defaultLocale: 'id',
      googleMapsUrl: validatedInput.mapsUrl || validatedInput.googleMapsUrl,
      operatingHours: {},
      phone: '',
      tagline: seed.tagline,
      brandingContent: {
        heroSubtitle: seed.heroSubtitle,
        heroTitle: seed.heroTitle,
        tagline: seed.tagline,
      },
      themeConfig: {
        layoutId: 'modern',
        themeColor: '#000000',
      },
    },
    categories: seed.categories.map(category => ({
      name: category.name,
      sortOrder: category.sortOrder,
    })),
    products: seed.products.map((product, idx) => ({
      name: product.name,
      basePrice: product.basePrice,
      categoryName: product.categoryName,
      description: product.description,
      duration: product.duration,
      imageGallery: [],
      imageUrl: null,
      originalPrice: product.originalPrice,
      sortOrder: idx,
      specifications: [],
      stock: null,
      variants: product.variants.map(variant => ({
        name: variant.name,
        required: variant.required,
        options: variant.options.map((option, optIdx) => ({
          label: option.label,
          priceModifier: option.priceModifier,
          sortOrder: optIdx,
        })),
      })),
    })),
  }

  const { tenant } = await persistGeneratedWebsite(generatedData)

  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN
  const protocol = baseDomain.includes('localhost') ? 'http' : 'https'
  const previewUrl = `${protocol}://${tenant.slug}.${baseDomain}`

  return {
    previewUrl,
    slug: tenant.slug,
    success: true,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      category: tenant.category,
      slug: tenant.slug,
      status: tenant.status,
    },
  }
}
