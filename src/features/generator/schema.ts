import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { z } from 'zod'

import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales'
import { specificationItemSchema } from '@/lib/schemas/catalog'
import { operatingHoursSchema } from '@/lib/schemas/operating-hours'
import {
  FooterSocialLinksSchema,
  GalleryBlockContentSchema,
  StorefrontThemeSchema,
} from '@/lib/schemas/storefront'

export interface StorefrontSeedInput {
  address?: string | null
  businessName: string
  businessType: BusinessType | null
  category: string
  city?: string | null
  contentLanguage: AppLocale
  primaryType?: string | null
  transactionIntent: TransactionIntent
}

const generatedSeedVariantOptionSchema = z.object({
  label: z.string().trim().min(1, { message: 'Variant option label is required' }),
  priceModifier: z.number().int(),
})

const generatedSeedVariantSchema = z
  .object({
    name: z.string().trim().min(1, { message: 'Variant name is required' }),
    options: z.array(generatedSeedVariantOptionSchema),
    required: z.boolean(),
  })
  .superRefine((variant, ctx) => {
    if (variant.options.length > 0 && !variant.options.some(option => option.priceModifier === 0)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Variant with options must include at least one 0 priceModifier base option',
        path: ['options'],
      })
    }
  })

const generatedSeedProductSchema = z
  .object({
    name: z.string().trim().min(1, { message: 'Product name is required' }),
    basePrice: z.number().int().positive(),
    categoryName: z.string().trim().min(1, { message: 'Product category name is required' }),
    description: z.string().trim().min(1, { message: 'Product description is required' }),
    duration: z.number().int().positive().nullable(),
    originalPrice: z.number().int().positive().nullable(),
    variants: z.array(generatedSeedVariantSchema),
  })
  .superRefine((product, ctx) => {
    if (product.originalPrice !== null && product.originalPrice <= product.basePrice) {
      ctx.addIssue({
        code: 'custom',
        message: 'originalPrice must be strictly greater than basePrice when provided',
        path: ['originalPrice'],
      })
    }
  })

const generatedSeedCategorySchema = z.object({
  name: z.string().trim().min(1, { message: 'Category name is required' }),
  sortOrder: z.number().int().nonnegative(),
})

export const generatedSeedSchema = z.object({
  categories: z.array(generatedSeedCategorySchema).min(2).max(4),
  heroSubtitle: z.string().trim().min(1),
  heroTitle: z.string().trim().min(1),
  products: z.array(generatedSeedProductSchema).min(4).max(6),
  tagline: z.string().trim().min(1),
})

export type GeneratedSeed = z.infer<typeof generatedSeedSchema>

export function validateGeneratedSeedForIntent(
  input: unknown,
  transactionIntent: TransactionIntent,
) {
  return generatedSeedSchema
    .superRefine((seed, ctx) => {
      if (transactionIntent !== 'appointment_booking') {
        return
      }
      seed.products.forEach((product, index) => {
        if (product.duration === null || product.duration <= 0) {
          ctx.addIssue({
            code: 'custom',
            message: 'duration minutes must be populated for appointment_booking services',
            path: ['products', index, 'duration'],
          })
        }
      })
    })
    .safeParse(input)
}

export const generateRequestSchema = z.object({
  contentLanguage: z.enum(SUPPORTED_LOCALES).optional(),
  replaceEmptyOnly: z.boolean().optional().default(true),
})

export type GenerateRequestInput = z.infer<typeof generateRequestSchema>

export const resolveMapsLinkInputSchema = z
  .object({
    input: z.string().trim().optional(),
    locale: z.enum(SUPPORTED_LOCALES).optional(),
    placeId: z.string().trim().optional(),
    url: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.input && !data.url && !data.placeId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Google Maps link or Place ID is required',
        path: ['input'],
      })
    }
  })
  .transform(data => ({
    input: (data.input || data.url || data.placeId || '').trim(),
    locale: data.locale,
  }))

export type ResolveMapsLinkInput = z.infer<typeof resolveMapsLinkInputSchema>

export const slugAvailabilityQuerySchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { message: 'Slug is required' })
    .max(50, { message: 'Slug must be 50 characters or fewer' })
    .regex(TENANT_SLUG_REGEX, {
      message: 'Slug must contain only lowercase letters, numbers, and hyphens',
    }),
})

export type SlugAvailabilityQuery = z.infer<typeof slugAvailabilityQuerySchema>

function parseNumericInteger(val: number | string): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val) : 0
  }
  const digits = val.replace(/[^\d-]/g, '')
  return digits ? Number.parseInt(digits, 10) : 0
}

const numericPriceSchema = z.union([z.number(), z.string()]).transform(parseNumericInteger)

const generatedVariantOptionSchema = z.object({
  label: z.string().trim().min(1, { message: 'Variant option label is required' }),
  priceModifier: z.union([z.number(), z.string()]).transform(parseNumericInteger).default(0),
  sortOrder: z.number().int().optional().default(0),
})

const generatedVariantSchema = z.object({
  name: z.string().trim().min(1, { message: 'Variant name is required' }),
  options: z.array(generatedVariantOptionSchema).default([]),
  required: z.boolean().optional().default(false),
})

const generatedProductSchema = z.object({
  name: z.string().trim().min(1, { message: 'Product name is required' }),
  basePrice: numericPriceSchema,
  categoryName: z.string().trim().optional(),
  description: z.string().trim().optional().default(''),
  duration: z.number().int().nullable().optional(),
  imageGallery: z.array(z.string()).optional().default([]),
  imageUrl: z.string().nullable().optional(),
  originalPrice: numericPriceSchema.nullable().optional(),
  sortOrder: z.number().int().optional().default(0),
  specifications: z.array(specificationItemSchema).optional().default([]),
  stock: z.number().int().nullable().optional(),
  variants: z.array(generatedVariantSchema).optional().default([]),
})

const generatedCategorySchema = z.object({
  name: z.string().trim().min(1, { message: 'Category name is required' }),
  slug: z.string().trim().optional(),
  sortOrder: z.number().int().optional().default(0),
})

const generatedBusinessMetadataSchema = z.object({
  name: z.string().trim().min(1, { message: 'Business name is required' }),
  address: z.string().trim().optional().default(''),
  category: z.string().trim().default('Retail'),
  city: z.string().trim().optional().default(''),
  defaultLocale: z.enum(SUPPORTED_LOCALES).optional(),
  galleryDescription: z.string().trim().optional(),
  galleryImages: GalleryBlockContentSchema.shape.images,
  googleMapsUrl: z.string().trim().optional(),
  heroImageUrl: z.string().trim().optional(),
  heroSubtitle: z.string().trim().optional(),
  heroTitle: z.string().trim().optional(),
  iconEmoji: z.string().trim().optional(),
  logoUrl: z.string().trim().optional(),
  menuDescription: z.string().trim().optional(),
  operatingHours: operatingHoursSchema.optional().default({}),
  phone: z.string().trim().optional().default(''),
  socialLinks: FooterSocialLinksSchema.optional(),
  tagline: z.string().trim().optional(),
  theme: StorefrontThemeSchema.optional().default({}),
})

export const generatedWebsiteSchema = z.object({
  business: generatedBusinessMetadataSchema,
  products: z.array(generatedProductSchema).min(1, { message: 'At least one product is required' }),
  categories: z
    .array(generatedCategorySchema)
    .min(1, { message: 'At least one category is required' }),
})

export type GeneratedWebsiteData = z.infer<typeof generatedWebsiteSchema>
