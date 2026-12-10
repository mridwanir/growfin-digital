import type { SpecificationItem } from '@/lib/schemas/catalog'

import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { organization } from './auth'

export const PRODUCT_STATUSES = ['active', 'draft', 'archived'] as const
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]

export type { SpecificationItem }

// ---------------------------------------------------------------------------
// Categories Table
// ---------------------------------------------------------------------------
export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    archivedAt: timestamp('archived_at', { mode: 'date', withTimezone: true }),
    slug: text('slug').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
  },
  table => [
    index('categories_organization_id_idx').on(table.organizationId),
    uniqueIndex('categories_organization_id_slug_idx').on(table.organizationId, table.slug),
  ],
)

// ---------------------------------------------------------------------------
// Products Table
// ---------------------------------------------------------------------------
export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    basePrice: bigint('base_price', { mode: 'number' }).notNull(), // in Indonesian Rupiah (IDR)
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    description: text('description'),
    duration: integer('duration'), // duration in minutes for services/grooming
    imageGallery: jsonb('image_gallery').$type<string[]>().default([]),
    imageStorageKey: text('image_storage_key'),
    imageUrl: text('image_url'),
    lowStockThreshold: integer('low_stock_threshold'),
    originalPrice: bigint('original_price', { mode: 'number' }),
    sku: text('sku'),
    sortOrder: integer('sort_order').notNull().default(0),
    specifications: jsonb('specifications').$type<SpecificationItem[]>().default([]),
    status: text('status').$type<ProductStatus>().notNull().default('active'),
    stock: integer('stock'),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
  },
  table => [
    index('products_organization_id_idx').on(table.organizationId),
    index('products_category_id_idx').on(table.categoryId),
    uniqueIndex('products_org_lower_sku_uidx')
      .on(table.organizationId, sql`lower(${table.sku})`)
      .where(sql`${table.sku} IS NOT NULL`),
  ],
)

// ---------------------------------------------------------------------------
// Product Variants Table
// ---------------------------------------------------------------------------
export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(), // e.g. "Size", "Storage", "Flavor"
    archivedAt: timestamp('archived_at', { mode: 'date', withTimezone: true }),
    required: boolean('required').notNull().default(false),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
  },
  table => [index('product_variants_product_id_idx').on(table.productId)],
)

// ---------------------------------------------------------------------------
// Variant Options Table
// ---------------------------------------------------------------------------
export const variantOptions = pgTable(
  'variant_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    label: text('label').notNull(), // e.g. "Large", "256 GB"
    priceModifier: bigint('price_modifier', { mode: 'number' }).notNull().default(0), // modifier in IDR
    sortOrder: integer('sort_order').notNull().default(0),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
  },
  table => [index('variant_options_variant_id_idx').on(table.variantId)],
)

export type Category = typeof categories.$inferSelect
export type NewCategory = typeof categories.$inferInsert
export type Product = typeof products.$inferSelect
export type NewProduct = typeof products.$inferInsert
export type ProductVariant = typeof productVariants.$inferSelect
export type VariantOption = typeof variantOptions.$inferSelect
