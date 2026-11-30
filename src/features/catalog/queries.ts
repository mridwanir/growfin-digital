import type { CatalogCounts, SerializedCategory, SerializedProduct } from './types'

import { and, count, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { tenants } from '@/features/auth/server'

import { serializeCategory, serializeProduct } from './serializers'

import 'server-only'

const uuidSchema = z.string().uuid()

export async function isTenantMember(tenantId: string, userId: string): Promise<boolean> {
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

  const productRows = await db.query.products.findMany({
    where: { organizationId: tenantId },
    with: {
      category: true,
      variants: {
        with: {
          options: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      },
    },
    orderBy: (table, { asc, desc }) => [asc(table.sortOrder), desc(table.createdAt)],
  })

  return productRows.map(product => serializeProduct(product))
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

  const product = await db.query.products.findFirst({
    where: { id: productId, organizationId: tenantId },
    with: {
      category: true,
      variants: {
        with: {
          options: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      },
    },
  })

  if (!product) {
    return null
  }

  return serializeProduct(product)
}
