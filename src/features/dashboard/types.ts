import type { BusinessType, OperatingHours, Tenant, TransactionIntent } from '@/db/schema/auth'
import type { Category, ProductStatus } from '@/db/schema/catalog'
import type { MerchantTenantSummary } from '@/features/auth'
import type { AppLocale } from '@/lib/i18n/locales'

export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

export const SETTINGS_TABS = ['general', 'hours', 'billing', 'domain'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

const SETTINGS_TAB_SET: ReadonlySet<string> = new Set(SETTINGS_TABS)

export function resolveSettingsTab(tab?: string | null): SettingsTab {
  return tab && SETTINGS_TAB_SET.has(tab) ? (tab as SettingsTab) : 'general'
}
export type TenantSettings = Tenant
export type { Category, MerchantTenantSummary }

export interface UpdateTenantSettingsInput {
  address?: string | null
  businessType?: BusinessType | null
  category?: string | null
  city?: string | null
  defaultLocale?: AppLocale
  name?: string
  operatingHours?: OperatingHours
  phone?: string | null
  transactionIntent?: TransactionIntent
}
export interface VariantOptionInput {
  label: string
  priceModifier?: number
  sortOrder?: number
}

export interface ProductVariantInput {
  name: string
  required?: boolean
  options: VariantOptionInput[]
}

export interface CreateProductInput {
  name: string
  description?: string | null
  basePrice: number
  originalPrice?: number | null
  stock?: number | null
  categoryId?: string | null
  imageUrl?: string | null
  imageStorageKey?: string | null
  imageGallery?: string[]
  status?: ProductStatus
  sortOrder?: number
  duration?: number | null
  variants?: ProductVariantInput[]
}

export interface UpdateProductInput {
  name?: string
  description?: string | null
  basePrice?: number
  originalPrice?: number | null
  stock?: number | null
  categoryId?: string | null
  imageUrl?: string | null
  imageStorageKey?: string | null
  imageGallery?: string[]
  status?: ProductStatus
  sortOrder?: number
  duration?: number | null
  variants?: ProductVariantInput[]
}

export interface ProductWithVariants {
  id: string
  name: string
  description: string | null
  basePrice: number
  originalPrice: number | null
  stock: number | null
  categoryId: string | null
  imageUrl: string | null
  imageStorageKey: string | null
  imageGallery: string[] | null
  lowStockThreshold: number | null
  sku: string | null
  status: ProductStatus
  sortOrder: number
  duration: number | null
  organizationId: string
  tenantId: string
  createdAt: Date
  updatedAt: Date
  variants: Array<{
    id: string
    name: string
    productId: string
    required: boolean
    options: Array<{
      id: string
      label: string
      priceModifier: number
      sortOrder: number
      variantId: string
    }>
  }>
}
