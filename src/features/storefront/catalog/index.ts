export { formatCurrency, getDiscountPercentage, hasValidDiscount } from '../utils/currency'
export { ProductCatalogCategoryBar } from './category-bar'
export { ProductCatalogContext, useOptionalProductCatalog, useProductCatalog } from './context'
export { ProductCatalogEmpty } from './empty'
export {
  FeaturedCategoryTrigger,
  type FeaturedCategoryTriggerProps,
} from './featured-category-trigger'
export {
  type StorefrontCatalogFilterContextValue,
  useOptionalStorefrontCatalogFilter,
  useStorefrontCatalogFilter,
} from './filter-context'
export {
  StorefrontCatalogFilterProvider,
  type StorefrontCatalogFilterProviderProps,
} from './filter-provider'
export { CatalogFilterShell, type CatalogFilterShellProps } from './filter-shell'
export { hasProductCustomizations } from './helpers'
export { ProductCatalogSearchInput } from './search-input'
export type {
  ProductCatalogCategoryBarProps,
  ProductCatalogContextValue,
  ProductCatalogEmptyProps,
  ProductCatalogSearchInputProps,
  ProductWithVariants,
} from './types'
