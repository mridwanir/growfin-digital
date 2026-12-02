import { z } from 'zod'

export const STOREFRONT_REGIONS = ['header', 'sections', 'footer'] as const
export const StorefrontRegionSchema = z.enum(STOREFRONT_REGIONS)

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

export const LEGACY_SECTION_TYPES = [
  'hero',
  'catalog',
  'reviews',
  'gallery',
  'operating_hours',
  'footer',
] as const
export const LegacySectionTypeSchema = z.enum(LEGACY_SECTION_TYPES)

const HeaderNavLinkSchema = z.object({
  href: z.string(),
  label: z.string(),
})

const DailyScheduleSchema = z.object({
  close: z.string(),
  day: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']),
  isClosed: z.boolean().optional(),
  open: z.string(),
})

const FooterSocialLinksSchema = z
  .object({
    facebook: z.string().optional(),
    googleMaps: z.string().optional(),
    instagram: z.string().optional(),
    tiktok: z.string().optional(),
    whatsapp: z.string().optional(),
  })
  .passthrough()

const GalleryBlockImageSchema = z.object({
  caption: z.string().optional(),
  imageUrl: z.string(),
})

const SerializedTestimonialSchema = z.object({
  authorName: z.string(),
  quote: z.string(),
  roleOrSource: z.string().optional(),
})

export const AnnouncementBarContentSchema = z
  .object({
    linkHref: z.string().optional(),
    linkLabel: z.string().optional(),
    text: z.string().optional(),
  })
  .passthrough()

export const HeaderNavContentSchema = z
  .object({
    logoUrl: z.string().optional(),
    navigation: z.array(HeaderNavLinkSchema).optional(),
    showSearch: z.boolean().optional(),
    showTray: z.boolean().optional(),
  })
  .passthrough()

export const HeroBlockContentSchema = z
  .object({
    catalogAnchorId: z.string().optional(),
    description: z.string().optional(),
    heroImageUrl: z.string().optional(),
    logoUrl: z.string().optional(),
    primaryButtonText: z.string().optional(),
    secondaryButtonText: z.string().optional(),
    showOperationalBadge: z.boolean().optional(),
    subtitle: z.string().optional(),
    title: z.string().optional(),
    whatsappButtonText: z.string().optional(),
  })
  .passthrough()

export const FeaturedCategoriesContentSchema = z
  .object({
    categoryIds: z.array(z.string()).optional(),
    description: z.string().optional(),
    maxItems: z.number().int().positive().optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const CatalogGridContentSchema = z
  .object({
    categoryId: z.string().nullable().optional(),
    cols: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
    description: z.string().optional(),
    searchPlaceholder: z.string().optional(),
    showCategoryBar: z.boolean().optional(),
    showSearch: z.boolean().optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const StoryContentSchema = z
  .object({
    body: z.string().optional(),
    ctaHref: z.string().optional(),
    ctaLabel: z.string().optional(),
    eyebrow: z.string().optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const GalleryBlockContentSchema = z
  .object({
    description: z.string().optional(),
    images: z.array(z.union([z.string(), GalleryBlockImageSchema])).optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const OperatingHoursBlockContentSchema = z
  .object({
    closeTime: z.string().optional(),
    description: z.string().optional(),
    isOpen: z.boolean().optional(),
    openTime: z.string().optional(),
    raw: z.string().optional(),
    schedules: z.array(DailyScheduleSchema).optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const ReviewsBlockContentSchema = z
  .object({
    description: z.string().optional(),
    googleMapsUrl: z.string().optional(),
    testimonials: z.array(SerializedTestimonialSchema).optional(),
    title: z.string().optional(),
  })
  .passthrough()

export const StorefrontFooterContentSchema = z
  .object({
    navigation: z.array(HeaderNavLinkSchema).optional(),
    socialLinks: FooterSocialLinksSchema.optional(),
    tagline: z.string().optional(),
  })
  .passthrough()

export const WhatsAppButtonContentSchema = z
  .object({
    label: z.string().optional(),
    prefillMessage: z.string().optional(),
  })
  .passthrough()

const baseBlockFields = {
  id: z.string().min(1),
  isVisible: z.boolean(),
  region: StorefrontRegionSchema,
  sortOrder: z.number().int().min(1),
}

export const StorefrontBlockSchema = z.discriminatedUnion('type', [
  z.object({
    ...baseBlockFields,
    type: z.literal('announcement_bar'),
    content: AnnouncementBarContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('header_nav'),
    content: HeaderNavContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('hero'),
    content: HeroBlockContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('featured_categories'),
    content: FeaturedCategoriesContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('catalog_grid'),
    content: CatalogGridContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('story'),
    content: StoryContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('gallery'),
    content: GalleryBlockContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('operating_hours'),
    content: OperatingHoursBlockContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('reviews'),
    content: ReviewsBlockContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('storefront_footer'),
    content: StorefrontFooterContentSchema.default({}),
  }),
  z.object({
    ...baseBlockFields,
    type: z.literal('whatsapp_button'),
    content: WhatsAppButtonContentSchema.default({}),
  }),
])

export const StorefrontThemeSchema = z
  .object({
    colorPalette: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
    fbType: z.enum(['DINE_IN', 'QUICK_SERVICE', 'PRE_ORDER']).optional(),
    fontFamily: z.string().optional(),
    fulfillmentModes: z.array(z.string()).optional(),
    heroSecondaryAction: z.enum(['whatsapp', 'cart', 'gallery']).optional(),
    layoutId: z.string().optional(),
    themeColor: z.string().optional(),
  })
  .passthrough()

export const StorefrontConfigSchema = z.object({
  sections: z.array(StorefrontBlockSchema),
  theme: StorefrontThemeSchema.default({}),
})

export type StorefrontConfigSchemaInput = z.input<typeof StorefrontConfigSchema>
export type StorefrontConfigSchemaOutput = z.output<typeof StorefrontConfigSchema>
