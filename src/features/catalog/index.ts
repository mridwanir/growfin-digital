export { CategoriesManager, type CategoriesManagerProps } from './categories/categories-manager'
export { CategoryFormDialog, type CategoryFormDialogProps } from './categories/category-form-dialog'
export {
  DeleteCategoryDialog,
  type DeleteCategoryDialogProps,
} from './categories/delete-category-dialog'
export { DEFAULT_CSV_COLUMN_GROUPS, serializeProductsToCsv } from './csv'
export type {
  CatalogCsvColumnGroup,
  ExportCatalogScope,
  SerializeProductsToCsvOptions,
} from './csv'
export { catalogPageParser, catalogSearchParams, filterAndSortCatalogProducts } from './filters'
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
export {
  type FeatureAccessState,
  type ProductFeatureAccess,
  resolveProductFeatureAccess,
} from './products/feature-access'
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
  buildBulkDeleteProductsSchema,
  buildBulkUpdateOperationSchema,
  buildBulkUpdateProductsSchema,
  buildCreateCategorySchema,
  buildCreateProductSchema,
  buildDeleteCategorySchema,
  buildDeleteProductSchema,
  buildReorderProductCategoriesSchema,
  buildSkuSchema,
  buildSpecificationItemSchema,
  buildUpdateCategorySchema,
  buildUpdateProductFieldsSchema,
  buildUpdateProductSchema,
  buildUpdateStockSchema,
  buildVariantOptionSchema,
  buildVariantSchema,
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_OPTIONS,
  CATALOG_STOCK_FILTERS,
  CATEGORY_SLUG_REGEX,
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_PRODUCT_GALLERY_IMAGES,
  MAX_PRODUCT_PHOTOS,
  SKU_MAX_LENGTH,
  slugifyCategoryName,
  STOCK_ADJUSTMENT_MODES,
} from './schemas'
export type {
  BulkDeleteProductsInput,
  BulkUpdateOperationInput,
  CreateProductCategoryInput,
  DeleteProductCategoryInput,
  DeleteProductInput,
  ReorderProductCategoriesInput,
  SkuInput,
  SpecificationItemInput,
  UpdateProductCategoryInput,
} from './schemas'
export { toCatalogCategory, toCatalogProduct } from './serializers'
export type { CatalogCategoryInput, CatalogProductInput } from './serializers'
export type * from './types'
