import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { buildDailyScheduleSchema } from '@/lib/schemas/operating-hours'

export const STOREFRONT_CONFIG_STATUSES = ['draft', 'published'] as const
export const StorefrontConfigStatusSchema = z.enum(STOREFRONT_CONFIG_STATUSES)
export type StorefrontConfigStatus = z.infer<typeof StorefrontConfigStatusSchema>

export const STOREFRONT_REGIONS = ['header', 'sections', 'footer'] as const
export const StorefrontRegionSchema = z.enum(STOREFRONT_REGIONS)
export type StorefrontRegion = z.infer<typeof StorefrontRegionSchema>

export const STOREFRONT_BLOCK_TYPES = [
  'announcement_bar',
  'header_nav',
  'hero',
  'featured_categories',
  'catalog_grid',
  'story',
  'gallery',
  'operating_hours',
  'reviews',
  'storefront_footer',
  'whatsapp_button',
] as const
export const StorefrontBlockTypeSchema = z.enum(STOREFRONT_BLOCK_TYPES)
export type StorefrontBlockType = z.infer<typeof StorefrontBlockTypeSchema>

export const LEGACY_SECTION_TYPES = [
  'hero',
  'catalog',
  'reviews',
  'gallery',
  'operating_hours',
  'footer',
] as const
export const LegacySectionTypeSchema = z.enum(LEGACY_SECTION_TYPES)
export type LegacySectionType = z.infer<typeof LegacySectionTypeSchema>

function createTypeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return {
    error: (issue: z.core.$ZodRawIssue) =>
      issue.input === undefined
        ? tCommon('validation.required')
        : tCommon('validation.invalidType', { expected }),
  }
}

function createSchemaErrors(tCommon?: LocaleTranslator<'common'>) {
  if (!tCommon) {
    return {
      array: undefined,
      boolean: undefined,
      fallback: undefined,
      int: undefined,
      invalidValue: undefined,
      number: undefined,
      object: undefined,
      record: undefined,
      required: undefined,
      string: undefined,
      minNumber: () => undefined,
    }
  }

  const fallbackMsg = tCommon('validation.fallback')
  const invalidValueMsg = tCommon('validation.invalidValue')

  return {
    array: createTypeError(tCommon, 'array'),
    boolean: createTypeError(tCommon, 'boolean'),
    fallback: { error: () => fallbackMsg },
    int: createTypeError(tCommon, 'int'),
    invalidValue: { error: () => invalidValueMsg },
    number: createTypeError(tCommon, 'number'),
    object: createTypeError(tCommon, 'object'),
    record: createTypeError(tCommon, 'record'),
    required: tCommon('validation.required'),
    string: createTypeError(tCommon, 'string'),
    minNumber: (minimum: number) => ({
      error: tCommon('validation.minNumber', { minimum: String(minimum) }),
    }),
  }
}

function buildContentSchemas(tCommon?: LocaleTranslator<'common'>) {
  const err = createSchemaErrors(tCommon)

  const headerNavLinkSchema = z.object(
    {
      href: z.string(err.string),
      label: z.string(err.string),
    },
    err.object,
  )

  const dailyScheduleSchema = buildDailyScheduleSchema(tCommon)

  const footerSocialLinksSchema = z
    .object(
      {
        facebook: z.string(err.string).optional(),
        googleMaps: z.string(err.string).optional(),
        instagram: z.string(err.string).optional(),
        tiktok: z.string(err.string).optional(),
        whatsapp: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const galleryBlockImageSchema = z.object(
    {
      caption: z.string(err.string).optional(),
      imageUrl: z.string(err.string),
    },
    err.object,
  )

  const serializedTestimonialSchema = z.object(
    {
      authorName: z.string(err.string),
      quote: z.string(err.string),
      roleOrSource: z.string(err.string).optional(),
    },
    err.object,
  )

  const announcementBarContentSchema = z
    .object(
      {
        linkHref: z.string(err.string).optional(),
        linkLabel: z.string(err.string).optional(),
        text: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const headerNavContentSchema = z
    .object(
      {
        logoUrl: z.string(err.string).optional(),
        navigation: z.array(headerNavLinkSchema, err.array).optional(),
        showSearch: z.boolean(err.boolean).optional(),
        showTray: z.boolean(err.boolean).optional(),
      },
      err.object,
    )
    .loose()

  const heroBlockContentSchema = z
    .object(
      {
        catalogAnchorId: z.string(err.string).optional(),
        description: z.string(err.string).optional(),
        heroImageUrl: z.string(err.string).optional(),
        iconEmoji: z.string(err.string).optional(),
        logoUrl: z.string(err.string).optional(),
        primaryButtonText: z.string(err.string).optional(),
        secondaryButtonText: z.string(err.string).optional(),
        showOperationalBadge: z.boolean(err.boolean).optional(),
        subtitle: z.string(err.string).optional(),
        title: z.string(err.string).optional(),
        whatsappButtonText: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const featuredCategoriesContentSchema = z
    .object(
      {
        categoryIds: z.array(z.string(err.string), err.array).optional(),
        description: z.string(err.string).optional(),
        maxItems: z.number(err.number).int(err.int).min(1, err.minNumber(1)).optional(),
        title: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const catalogGridContentSchema = z
    .object(
      {
        categoryId: z.string(err.string).nullable().optional(),
        description: z.string(err.string).optional(),
        searchPlaceholder: z.string(err.string).optional(),
        showCategoryBar: z.boolean(err.boolean).optional(),
        showSearch: z.boolean(err.boolean).optional(),
        title: z.string(err.string).optional(),
        cols: z
          .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], err.fallback)
          .optional(),
      },
      err.object,
    )
    .loose()

  const storyContentSchema = z
    .object(
      {
        body: z.string(err.string).optional(),
        ctaHref: z.string(err.string).optional(),
        ctaLabel: z.string(err.string).optional(),
        eyebrow: z.string(err.string).optional(),
        title: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const galleryBlockContentSchema = z
    .object(
      {
        description: z.string(err.string).optional(),
        title: z.string(err.string).optional(),
        images: z
          .array(z.union([z.string(err.string), galleryBlockImageSchema], err.fallback), err.array)
          .optional(),
      },
      err.object,
    )
    .loose()

  const operatingHoursBlockContentSchema = z
    .object(
      {
        description: z.string(err.string).optional(),
        isOpen: z.boolean(err.boolean).optional(),
        raw: z.string(err.string).optional(),
        schedules: z.array(dailyScheduleSchema, err.array).optional(),
        title: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const reviewsBlockContentSchema = z
    .object(
      {
        description: z.string(err.string).optional(),
        googleMapsUrl: z.string(err.string).optional(),
        testimonials: z.array(serializedTestimonialSchema, err.array).optional(),
        title: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const storefrontFooterContentSchema = z
    .object(
      {
        navigation: z.array(headerNavLinkSchema, err.array).optional(),
        socialLinks: footerSocialLinksSchema.optional(),
        tagline: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  const whatsappButtonContentSchema = z
    .object(
      {
        label: z.string(err.string).optional(),
        prefillMessage: z.string(err.string).optional(),
      },
      err.object,
    )
    .loose()

  return {
    announcementBarContentSchema,
    catalogGridContentSchema,
    dailyScheduleSchema,
    featuredCategoriesContentSchema,
    footerSocialLinksSchema,
    galleryBlockContentSchema,
    galleryBlockImageSchema,
    headerNavContentSchema,
    headerNavLinkSchema,
    heroBlockContentSchema,
    operatingHoursBlockContentSchema,
    reviewsBlockContentSchema,
    serializedTestimonialSchema,
    storefrontFooterContentSchema,
    storyContentSchema,
    whatsappButtonContentSchema,
  }
}

const defaultContentSchemas = buildContentSchemas()

export const HeaderNavLinkSchema = defaultContentSchemas.headerNavLinkSchema
export const FooterSocialLinksSchema = defaultContentSchemas.footerSocialLinksSchema
export const GalleryBlockImageSchema = defaultContentSchemas.galleryBlockImageSchema
export const SerializedTestimonialSchema = defaultContentSchemas.serializedTestimonialSchema
export const AnnouncementBarContentSchema = defaultContentSchemas.announcementBarContentSchema
export const HeaderNavContentSchema = defaultContentSchemas.headerNavContentSchema
export const HeroBlockContentSchema = defaultContentSchemas.heroBlockContentSchema
export const FeaturedCategoriesContentSchema = defaultContentSchemas.featuredCategoriesContentSchema
export const CatalogGridContentSchema = defaultContentSchemas.catalogGridContentSchema
export const StoryContentSchema = defaultContentSchemas.storyContentSchema
export const GalleryBlockContentSchema = defaultContentSchemas.galleryBlockContentSchema
export const OperatingHoursBlockContentSchema =
  defaultContentSchemas.operatingHoursBlockContentSchema
export const ReviewsBlockContentSchema = defaultContentSchemas.reviewsBlockContentSchema
export const StorefrontFooterContentSchema = defaultContentSchemas.storefrontFooterContentSchema
export const WhatsAppButtonContentSchema = defaultContentSchemas.whatsappButtonContentSchema

export function buildStorefrontBlockSchema(tCommon?: LocaleTranslator<'common'>) {
  const err = createSchemaErrors(tCommon)
  const content = buildContentSchemas(tCommon)

  const baseBlockFields = {
    id: z.string(err.string).min(1, err.required),
    isVisible: z.boolean(err.boolean),
    region: z.enum(STOREFRONT_REGIONS, err.invalidValue),
    sortOrder: z.number(err.number).int(err.int).min(1, err.minNumber(1)),
  }

  return z.discriminatedUnion(
    'type',
    [
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('announcement_bar'),
          content: content.announcementBarContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('header_nav'),
          content: content.headerNavContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('hero'),
          content: content.heroBlockContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('featured_categories'),
          content: content.featuredCategoriesContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('catalog_grid'),
          content: content.catalogGridContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('story'),
          content: content.storyContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('gallery'),
          content: content.galleryBlockContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('operating_hours'),
          content: content.operatingHoursBlockContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('reviews'),
          content: content.reviewsBlockContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('storefront_footer'),
          content: content.storefrontFooterContentSchema.default({}),
        },
        err.object,
      ),
      z.object(
        {
          ...baseBlockFields,
          type: z.literal('whatsapp_button'),
          content: content.whatsappButtonContentSchema.default({}),
        },
        err.object,
      ),
    ],
    err.fallback,
  )
}

export function buildStorefrontThemeSchema(tCommon?: LocaleTranslator<'common'>) {
  const schemaErrors = createSchemaErrors(tCommon)

  const colorPaletteObjectSchema = z
    .object(
      {
        accent: z.string(schemaErrors.string).optional(),
        background: z.string(schemaErrors.string).optional(),
        foreground: z.string(schemaErrors.string).optional(),
        primary: z.string(schemaErrors.string).optional(),
        secondary: z.string(schemaErrors.string).optional(),
      },
      schemaErrors.object,
    )
    .loose()

  return z
    .object(
      {
        fontFamily: z.string(schemaErrors.string).optional(),
        fulfillmentModes: z.array(z.string(schemaErrors.string), schemaErrors.array).optional(),
        layoutId: z.string(schemaErrors.string).optional(),
        themeColor: z.string(schemaErrors.string).optional(),
        colorPalette: z
          .union([z.string(schemaErrors.string), colorPaletteObjectSchema], schemaErrors.fallback)
          .optional(),
        fbType: z
          .enum(['DINE_IN', 'QUICK_SERVICE', 'PRE_ORDER'], schemaErrors.invalidValue)
          .optional(),
        heroSecondaryAction: z
          .enum(['whatsapp', 'cart', 'gallery'], schemaErrors.invalidValue)
          .optional(),
      },
      schemaErrors.object,
    )
    .loose()
}

export function buildStorefrontConfigSchema(tCommon?: LocaleTranslator<'common'>) {
  const err = createSchemaErrors(tCommon)

  return z.object(
    {
      blocks: z.array(buildStorefrontBlockSchema(tCommon), err.array),
      theme: buildStorefrontThemeSchema(tCommon).default({}),
    },
    err.object,
  )
}

export const StorefrontBlockSchema = buildStorefrontBlockSchema()
export const StorefrontThemeSchema = buildStorefrontThemeSchema()
export const StorefrontConfigSchema = buildStorefrontConfigSchema()

export type HeaderNavLink = z.infer<typeof HeaderNavLinkSchema>
export type FooterSocialLinks = z.infer<typeof FooterSocialLinksSchema>
export type GalleryBlockImage = z.infer<typeof GalleryBlockImageSchema>
export type SerializedTestimonial = z.infer<typeof SerializedTestimonialSchema>
export type AnnouncementBarContent = z.infer<typeof AnnouncementBarContentSchema>
export type HeaderNavContent = z.infer<typeof HeaderNavContentSchema>
export type HeroBlockContent = z.infer<typeof HeroBlockContentSchema>
export type FeaturedCategoriesContent = z.infer<typeof FeaturedCategoriesContentSchema>
export type CatalogGridContent = z.infer<typeof CatalogGridContentSchema>
export type StoryContent = z.infer<typeof StoryContentSchema>
export type GalleryBlockContent = z.infer<typeof GalleryBlockContentSchema>
export type OperatingHoursBlockContent = z.infer<typeof OperatingHoursBlockContentSchema>
export type ReviewsBlockContent = z.infer<typeof ReviewsBlockContentSchema>
export type StorefrontFooterContent = z.infer<typeof StorefrontFooterContentSchema>
export type WhatsAppButtonContent = z.infer<typeof WhatsAppButtonContentSchema>

export type StorefrontBlockUnion = z.infer<typeof StorefrontBlockSchema>
export interface StorefrontBlock<
  TContent extends Record<string, unknown> = StorefrontBlockUnion['content'],
> {
  id: string
  type: StorefrontBlockType
  content: TContent
  isVisible: boolean
  region: StorefrontRegion
  sortOrder: number
}
export type StorefrontTheme = z.infer<typeof StorefrontThemeSchema>

export type StorefrontConfigSchemaInput = z.input<typeof StorefrontConfigSchema>
export type StorefrontConfigSchemaOutput = z.output<typeof StorefrontConfigSchema>
