// PROTOTYPE: Throwaway storefront engine types for /prototype/storefront-engine

export type StorefrontRegion = 'header' | 'sections' | 'footer'

export type HeaderBlockType = 'announcement_bar' | 'header_nav'

export type SectionBlockType =
  | 'hero'
  | 'featured_categories'
  | 'catalog_grid'
  | 'story'
  | 'gallery'
  | 'operating_hours'
  | 'reviews'

export type FooterBlockType = 'storefront_footer' | 'whatsapp_button'

export type BlockType = HeaderBlockType | SectionBlockType | FooterBlockType

export type TransactionIntent =
  | 'direct_order'
  | 'appointment_booking'
  | 'inquiry_quote'
  | 'reservation'

export interface StorefrontBlock<T = Record<string, unknown>> {
  id: string
  region: StorefrontRegion
  type: BlockType
  sortOrder: number
  isVisible: boolean
  content: T
}

export interface BlockDefinition {
  type: BlockType
  region: StorefrontRegion
  label: string
  description: string
  icon: string
  maxPerRegion?: number
  defaultContent: Record<string, unknown>
}

export interface ThemeManifest {
  id: string
  name: string
  tagline: string
  previewImage: string
  badge?: string
  allowedBlocks: Record<StorefrontRegion, BlockType[]>
  palette: {
    background: string
    surface: string
    foreground: string
    muted: string
    primary: string
    primaryForeground: string
    accent: string
    border: string
  }
  typography: {
    headingFont: string
    bodyFont: string
  }
}

export interface UpcomingTheme {
  id: string
  name: string
  tagline: string
  badge: 'Soon'
  accentColor: string
}

export interface SerializedTenant {
  id: string
  name: string
  slug: string
  tagline: string
  description: string
  category: string
  logoUrl?: string | null
  phone?: string | null
  waNumber?: string | null
  address: string
  city: string
  fulfillmentModes: string[]
  operationalStatus: string
}

export interface SerializedCategory {
  id: string
  name: string
  slug: string
  description?: string
  imageUrl?: string
  sortOrder: number
}

export interface ProductVariantOption {
  id: string
  label: string
  priceModifier: number
}

export interface ProductVariantGroup {
  id: string
  name: string
  required: boolean
  options: ProductVariantOption[]
}

export interface ProductAddon {
  id: string
  name: string
  price: number
}

export interface SerializedProduct {
  id: string
  categoryId: string
  name: string
  description: string
  basePrice: number
  originalPrice: number | null
  imageUrl: string
  badge?: string
  isFeatured?: boolean
  inStock?: boolean
  unitLabel?: string
  variants?: ProductVariantGroup[]
  addons?: ProductAddon[]
}

export interface SerializedTestimonial {
  id: string
  authorName: string
  authorRole?: string
  rating: number
  text: string
  dateLabel: string
}

export interface SelectionTrayItem {
  id: string
  productId: string
  name: string
  imageUrl: string
  basePrice: number
  unitPrice: number
  quantity: number
  subtotal: number
  selectedVariants?: Record<string, string>
  selectedAddons?: string[]
  notes?: string
}

export interface HistoryState<T = StorefrontBlock[]> {
  past: T[]
  present: T
  future: T[]
  maxSteps: number
}
