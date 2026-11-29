// PROTOTYPE: Barrel export for /prototype/storefront-engine

// Types
export type {
  BlockDefinition,
  BlockType,
  FooterBlockType,
  HeaderBlockType,
  HistoryState,
  ProductAddon,
  ProductVariantGroup,
  ProductVariantOption,
  SectionBlockType,
  SelectionTrayItem,
  SerializedCategory,
  SerializedProduct,
  SerializedTenant,
  SerializedTestimonial,
  StorefrontBlock,
  StorefrontRegion,
  ThemeManifest,
  TransactionIntent,
  UpcomingTheme,
} from './types'

// Registry: constants, catalog, manifest, block helpers, history helpers
export {
  BLOCK_CATALOG,
  INITIAL_ROAST_CRAFT_BLOCKS,
  ROAST_CRAFT_MANIFEST,
  UPCOMING_THEMES,
  addBlock,
  createHistory,
  deleteBlock,
  getRegionBlocks,
  moveBlock,
  pushHistory,
  redoHistory,
  toggleBlockVisibility,
  undoHistory,
  updateBlockContent,
} from './registry'

// Mock data
export {
  formatIdr,
  MOCK_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_TENANT_BASE,
  MOCK_TESTIMONIALS,
} from './mock-data'

// Intent primitives
export {
  CatalogFilterProvider,
  StorefrontIntent,
  TRANSACTION_INTENT_ADAPTERS,
  useCatalogFilter,
} from './intent-primitives'
