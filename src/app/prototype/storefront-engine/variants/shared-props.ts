import type {
  SerializedCategory,
  SerializedProduct,
  SerializedTenant,
  SerializedTestimonial,
  StorefrontBlock,
} from '@/features/storefront/prototype-engine'

export interface VariantRenderProps {
  blocks: StorefrontBlock[]
  tenant: SerializedTenant
  categories: SerializedCategory[]
  products: SerializedProduct[]
  testimonials: SerializedTestimonial[]
  selectedBlockId: string | null
  onSelectBlock?: (id: string) => void
}
