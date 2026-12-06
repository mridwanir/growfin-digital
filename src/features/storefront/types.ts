import type {
  AnnouncementBarContent,
  CatalogGridContent,
  FeaturedCategoriesContent,
  FooterSocialLinks,
  GalleryBlockContent,
  GalleryBlockImage,
  HeaderNavContent,
  HeaderNavLink,
  HeroBlockContent,
  OperatingHoursBlockContent,
  ReviewsBlockContent,
  SerializedTestimonial,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontFooterContent,
  StorefrontRegion,
  StorefrontTheme,
  StoryContent,
  WhatsAppButtonContent,
} from '@/lib/schemas/storefront'

export type {
  AnnouncementBarContent,
  CatalogGridContent,
  FeaturedCategoriesContent,
  FooterSocialLinks,
  GalleryBlockContent,
  GalleryBlockImage,
  HeaderNavContent,
  HeaderNavLink,
  HeroBlockContent,
  OperatingHoursBlockContent,
  ReviewsBlockContent,
  SerializedTestimonial,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontFooterContent,
  StorefrontRegion,
  StorefrontTheme,
  StoryContent,
  WhatsAppButtonContent,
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
