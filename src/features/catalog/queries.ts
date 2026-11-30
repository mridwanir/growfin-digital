import type { CatalogCounts, SerializedCategory, SerializedProduct } from './types'
import type { ProductVariant, VariantOption } from '@/db/schema/catalog'

import { and, count, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { tenants } from '@/features/auth/server'

import { serializeCategory, serializeProduct } from './serializers'

import 'server-only'

const uuidSchema = z.string().uuid()

async function isTenantMember(tenantId: string, userId: string): Promise<boolean> {
  if (!tenantId || !userId) {
    return false
  }

  const [row] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .innerJoin(member, eq(member.organizationId, tenants.id))
    .where(and(eq(tenants.id, tenantId), eq(member.userId, userId)))
    .limit(1)

  return Boolean(row)
}

/**
 * Returns total category and product counts across all statuses for a tenant.
 */
export async function getTenantCatalogCounts(tenantId: string): Promise<CatalogCounts> {
  const [[categoryRow], [productRow]] = await Promise.all([
    db.select({ value: count() }).from(categories).where(eq(categories.organizationId, tenantId)),
    db.select({ value: count() }).from(products).where(eq(products.organizationId, tenantId)),
  ])

  return {
    categoryCount: categoryRow?.value ?? 0,
    productCount: productRow?.value ?? 0,
  }
}

/**
 * Lists all categories for a tenant ordered by sortOrder, name with per-category product counts.
 */
export async function getTenantCategories(
  tenantId: string,
  userId: string,
): Promise<SerializedCategory[] | null> {
  const isMember = await isTenantMember(tenantId, userId)
  if (!isMember) {
    return null
  }

  const [categoryRows, productCountRows] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(eq(categories.organizationId, tenantId))
      .orderBy(categories.sortOrder, categories.name),
    db
      .select({
        categoryId: products.categoryId,
        value: count(),
      })
      .from(products)
      .where(and(eq(products.organizationId, tenantId), isNotNull(products.categoryId)))
      .groupBy(products.categoryId),
  ])

  const countByCategoryId = new Map<string, number>()
  for (const row of productCountRows) {
    if (row.categoryId) {
      countByCategoryId.set(row.categoryId, row.value)
    }
  }

  return categoryRows.map(category =>
    serializeCategory(category, countByCategoryId.get(category.id) ?? 0),
  )
}

/**
 * Returns all serialized products for a tenant with category names, variants, and options.
 */
export async function getTenantProducts(
  tenantId: string,
  userId: string,
): Promise<SerializedProduct[] | null> {
  const isMember = await isTenantMember(tenantId, userId)
  if (!isMember) {
    return null
  }

  const productRows = await db
    .select()
    .from(products)
    .where(eq(products.organizationId, tenantId))
    .orderBy(products.sortOrder, desc(products.createdAt))

  if (productRows.length === 0) {
    return []
  }

  const productIds = productRows.map(p => p.id)
  const categoryIds = Array.from(
    new Set(productRows.map(p => p.categoryId).filter((id): id is string => id !== null)),
  )

  const [categoryRows, variantRows] = await Promise.all([
    categoryIds.length > 0
      ? db
          .select({ id: categories.id, name: categories.name })
          .from(categories)
          .where(and(eq(categories.organizationId, tenantId), inArray(categories.id, categoryIds)))
      : Promise.resolve([]),
    db.select().from(productVariants).where(inArray(productVariants.productId, productIds)),
  ])

  let optionRows: VariantOption[] = []
  if (variantRows.length > 0) {
    const variantIds = variantRows.map(v => v.id)
    optionRows = await db
      .select()
      .from(variantOptions)
      .where(inArray(variantOptions.variantId, variantIds))
      .orderBy(variantOptions.sortOrder)
  }

  const categoryNameById = new Map<string, string>()
  for (const cat of categoryRows) {
    categoryNameById.set(cat.id, cat.name)
  }

  const optionsByVariantId = new Map<string, VariantOption[]>()
  for (const opt of optionRows) {
    const list = optionsByVariantId.get(opt.variantId) ?? []
    list.push(opt)
    optionsByVariantId.set(opt.variantId, list)
  }

  const variantsByProductId = new Map<
    string,
    Array<ProductVariant & { options: VariantOption[] }>
  >()
  for (const variant of variantRows) {
    const list = variantsByProductId.get(variant.productId) ?? []
    list.push({
      ...variant,
      options: optionsByVariantId.get(variant.id) ?? [],
    })
    variantsByProductId.set(variant.productId, list)
  }

  return productRows.map(product =>
    serializeProduct({
      ...product,
      categoryName: product.categoryId ? (categoryNameById.get(product.categoryId) ?? null) : null,
      variants: variantsByProductId.get(product.id) ?? [],
    }),
  )
}

/**
 * Returns a single serialized product by ID with category name, variants, and options.
 */
export async function getProductById(
  tenantId: string,
  userId: string,
  productId: string,
): Promise<SerializedProduct | null> {
  if (!uuidSchema.safeParse(productId).success) {
    return null
  }

  const isMember = await isTenantMember(tenantId, userId)
  if (!isMember) {
    return null
  }

  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.organizationId, tenantId)))
    .limit(1)

  if (!product) {
    return null
  }

  const [categoryRow, variantRows] = await Promise.all([
    product.categoryId
      ? db
          .select({ name: categories.name })
          .from(categories)
          .where(
            and(eq(categories.id, product.categoryId), eq(categories.organizationId, tenantId)),
          )
          .limit(1)
          .then(rows => rows[0] ?? null)
      : Promise.resolve(null),
    db.select().from(productVariants).where(eq(productVariants.productId, productId)),
  ])

  let optionRows: VariantOption[] = []
  if (variantRows.length > 0) {
    const variantIds = variantRows.map(v => v.id)
    optionRows = await db
      .select()
      .from(variantOptions)
      .where(inArray(variantOptions.variantId, variantIds))
      .orderBy(variantOptions.sortOrder)
  }

  const optionsByVariantId = new Map<string, VariantOption[]>()
  for (const opt of optionRows) {
    const list = optionsByVariantId.get(opt.variantId) ?? []
    list.push(opt)
    optionsByVariantId.set(opt.variantId, list)
  }

  return serializeProduct({
    ...product,
    categoryName: categoryRow?.name ?? null,
    variants: variantRows.map(variant => ({
      ...variant,
      options: optionsByVariantId.get(variant.id) ?? [],
    })),
  })
}
