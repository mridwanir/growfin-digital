import type { ProductWithVariants } from './catalog/types'
import type { Serializable } from './utils/serialization'
import type { DailySchedule, Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type {
  FooterSocialLinks,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontRegion,
} from '@/db/schema/storefront'

export type { StorefrontBlock, StorefrontBlockType, StorefrontRegion }

export interface AnnouncementBarContent {
  text?: string
  linkLabel?: string
  linkHref?: string
  [key: string]: unknown
}

export interface HeaderNavLink {
  href: string
  label: string
}

export interface HeaderNavContent {
  logoUrl?: string
  showSearch?: boolean
  showTray?: boolean
  navigation?: HeaderNavLink[]
  [key: string]: unknown
}

export interface HeroBlockContent {
  title?: string
  subtitle?: string
  description?: string
  heroImageUrl?: string
  logoUrl?: string
  primaryButtonText?: string
  secondaryButtonText?: string
  catalogAnchorId?: string
  showOperationalBadge?: boolean
  [key: string]: unknown
}

export interface FeaturedCategoriesContent {
  title?: string
  description?: string
  categoryIds?: string[]
  maxItems?: number
  [key: string]: unknown
}

export interface CatalogGridContent {
  title?: string
  description?: string
  categoryId?: string | null
  searchPlaceholder?: string
  showSearch?: boolean
  showCategoryBar?: boolean
  cols?: 1 | 2 | 3 | 4
  [key: string]: unknown
}

export interface StoryContent {
  eyebrow?: string
  title?: string
  body?: string
  ctaLabel?: string
  ctaHref?: string
  [key: string]: unknown
}

export interface GalleryBlockImage {
  imageUrl: string
  caption?: string
}

export interface GalleryBlockContent {
  title?: string
  description?: string
  images?: Array<string | GalleryBlockImage>
  [key: string]: unknown
}

export interface OperatingHoursBlockContent {
  title?: string
  description?: string
  schedules?: DailySchedule[]
  raw?: string
  isOpen?: boolean
  openTime?: string
  closeTime?: string
  [key: string]: unknown
}

export interface SerializedTestimonial {
  authorName: string
  quote: string
  roleOrSource?: string
}

export interface ReviewsBlockContent {
  title?: string
  description?: string
  testimonials?: SerializedTestimonial[]
  googleMapsUrl?: string
  [key: string]: unknown
}

export interface StorefrontFooterContent {
  tagline?: string
  socialLinks?: FooterSocialLinks
  navigation?: HeaderNavLink[]
  [key: string]: unknown
}

export interface WhatsAppButtonContent {
  label?: string
  prefillMessage?: string
  [key: string]: unknown
}

export interface ThemeTokens {
  accent: string
  accentHover: string
  accentSubtle: string
  accentDark: string
}

export interface ThemeManifest {
  id: string
  name: string
  subtitle: string
  status: 'active' | 'soon'
  allowedBlocks: Record<StorefrontRegion, StorefrontBlockType[]>
  defaultBlocks: StorefrontBlock[]
  defaultTokens: ThemeTokens
}

export interface UpcomingTheme {
  id: string
  name: string
  subtitle: string
  status: 'soon'
  accentColor: string
}

export type SerializedTenant = Serializable<Tenant>
export type SerializedCategory = Serializable<Category>
export type SerializedProduct = Serializable<ProductWithVariants>
