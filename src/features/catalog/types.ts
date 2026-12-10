import type {
  BulkUpdateOperationInput,
  BulkUpdateProductsInput,
  CreateProductCategoryInput,
  CreateProductInput,
  UpdateProductCategoryInput,
  UpdateProductFieldsInput,
  UpdateProductInput,
  UpdateStockInput,
} from './schemas'
import type {
  Category,
  Product,
  ProductStatus,
  ProductVariant,
  SpecificationItem,
  VariantOption,
} from '@/db/schema/catalog'

export type CatalogProductSort =
  | 'default'
  | 'newest'
  | 'name_asc'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'

export type CatalogStockFilter = 'low' | 'out' | 'untracked'

export interface CatalogFilterState {
  category?: string[]
  page?: number
  q?: string
  sort?: CatalogProductSort
  status?: ProductStatus[]
  stock?: CatalogStockFilter[]
}

export type StockAdjustmentMode = 'set' | 'add' | 'subtract'

export interface VariantOptionInput {
  label: string
  priceModifier?: number
  sortOrder?: number
}

export interface ProductVariantInput {
  name: string
  options: VariantOptionInput[]
  required?: boolean
}

export type SpecificationInput = SpecificationItem

export type {
  BulkUpdateProductsInput,
  CreateProductInput,
  UpdateProductFieldsInput,
  UpdateProductInput,
  UpdateStockInput,
}

export type CreateCategoryInput = CreateProductCategoryInput

export type UpdateCategoryInput = UpdateProductCategoryInput

export type BulkUpdateProductsOperation = BulkUpdateOperationInput

export interface CatalogCounts {
  categoryCount: number
  productCount: number
}

export type CatalogVariantOption = VariantOption

export type CatalogProductVariant = Omit<ProductVariant, 'archivedAt'> & {
  options: CatalogVariantOption[]
}

export type CatalogProduct = Omit<Product, 'imageGallery' | 'organizationId' | 'specifications'> & {
  categoryName: string | null
  imageGallery: string[]
  specifications: SpecificationItem[]
  variants: CatalogProductVariant[]
}

export type CatalogCategory = Omit<Category, 'archivedAt' | 'organizationId'> & {
  /**
   * Set when the category is archived; hidden from the storefront and product forms.
   */
  archivedAt?: Date | null
  productCount: number
}
