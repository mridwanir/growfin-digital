export { CategoriesManager, type CategoriesManagerProps } from './categories/categories-manager'
export { CategoryFormDialog, type CategoryFormDialogProps } from './categories/category-form-dialog'
export {
  DeleteCategoryDialog,
  type DeleteCategoryDialogProps,
} from './categories/delete-category-dialog'
export { DEFAULT_CSV_COLUMN_GROUPS, sanitizeCsvCell, serializeProductsToCsv } from './csv'
export type {
  CatalogCsvColumnGroup,
  ExportCatalogScope,
  SerializeProductsToCsvOptions,
} from './csv'
export {
  buildCatalogSearchParams,
  filterAndSortCatalogProducts,
  parseCatalogSearchParams,
} from './filters'
export type { FilteredCatalogResult, NormalizedCatalogFilterState } from './filters'
export { computeCatalogKpis, getProductStockState, isProductLowStock } from './kpis'
export type { CatalogKpis, ProductStockState } from './kpis'
export { BulkActionsBar, type BulkActionsBarProps } from './products/bulk-actions-bar'
export {
  DeleteProductsDialog,
  type DeleteProductsDialogProps,
  type DeleteProductTarget,
} from './products/delete-products-dialog'
export {
  ExportCatalogDialog,
  type ExportCatalogDialogProps,
} from './products/export-catalog-dialog'
export { KpiSummaryRow, type KpiSummaryRowProps } from './products/kpi-summary-row'
export { MediaGalleryField, type MediaGalleryFieldProps } from './products/media-gallery-field'
export {
  ProductCapacityGate,
  type ProductCapacityGateProps,
} from './products/product-capacity-gate'
export { ProductForm, type ProductFormProps, type ProductMediaState } from './products/product-form'
export { ProductsTable, type ProductsTableProps } from './products/products-table'
export { ProductsWorkspace, type ProductsWorkspaceProps } from './products/products-workspace'
export { ToolbarFilters, type ToolbarFiltersProps } from './products/toolbar-filters'
export { UpdateStockDialog, type UpdateStockDialogProps } from './products/update-stock-dialog'
export { VariantsBuilder, type VariantsBuilderProps } from './products/variants-builder'
export {
  bulkDeleteProductsSchema,
  bulkUpdateOperationSchema,
  bulkUpdateProductsSchema,
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_OPTIONS,
  CATALOG_STOCK_FILTERS,
  CATEGORY_FIELD_MESSAGES,
  CATEGORY_SLUG_REGEX,
  createProductCategorySchema,
  createProductSchema,
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_PRODUCT_GALLERY_IMAGES,
  MAX_PRODUCT_PHOTOS,
  PRODUCT_FIELD_MESSAGES,
  reorderProductCategoriesSchema,
  SKU_MAX_LENGTH,
  skuSchema,
  slugifyCategoryName,
  specificationItemSchema,
  STOCK_ADJUSTMENT_MODES,
  updateProductCategorySchema,
  updateProductSchema,
  updateStockSchema,
  variantOptionSchema,
  variantSchema,
} from './schemas'
export { serializeCategory, serializeProduct } from './serializers'
export type { CategorySerializationInput, ProductSerializationInput } from './serializers'
export type * from './types'
