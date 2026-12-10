'use server'

import type {
  BulkUpdateProductsInput,
  CatalogCategory,
  CatalogProduct,
  ProductVariantInput,
  UpdateProductInput,
} from './types'
import type { ProductStatus } from '@/db/schema/catalog'
import type { Tenant } from '@/features/auth/server'
import type { RestrictedProductField } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { and, count, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { revalidatePath, updateTag } from 'next/cache'
import { z } from 'zod'

import { db } from '@/db'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { tenants } from '@/features/auth/server'
import {
  canCreateCategory,
  canCreateProduct,
  findRestrictedProductWrites,
  getMinimumTierForFeature,
  resolveTenantEntitlements,
} from '@/features/billing'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  ActionServerError,
  extractPgErrorInfo,
  flattenNestedValidationErrors,
  resolveActionLocale,
  returnValidationErrors,
  tenantActionClient,
} from '@/lib/safe-action'

import { getProductById, getTenantCategories } from './queries'
import {
  buildArchiveCategorySchema,
  buildArchiveProductsSchema,
  buildBulkUpdateProductsSchema,
  buildCreateCategorySchema,
  buildCreateProductSchema,
  buildReorderProductCategoriesSchema,
  buildUpdateCategorySchema,
  buildUpdateProductSchema,
  buildUpdateStockSchema,
  DEFAULT_LOW_STOCK_THRESHOLD,
  slugifyCategoryName,
} from './schemas'
import { toCatalogCategory } from './serializers'
import {
  collectRemovedProductStorageKeys,
  deleteProductStorageKeysBestEffort,
} from './storage-cleanup'

import 'server-only'

export type { CatalogCategory, CatalogProduct }

function revalidateCatalogPaths(tenant: Pick<Tenant, 'customDomain' | 'slug'>, productId?: string) {
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/products')
  revalidatePath('/dashboard/products/categories')
  revalidatePath('/dashboard/editor')
  revalidatePath(`/site/${tenant.slug}`)
  revalidatePath(`/preview/${tenant.slug}`)
  updateTag(`storefront-${tenant.slug}`)
  if (tenant.customDomain) {
    revalidatePath(`/site/${tenant.customDomain}`)
    updateTag(`storefront-${tenant.customDomain}`)
  }
  if (productId) {
    revalidatePath(`/dashboard/products/${productId}/edit`)
  }
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function insertVariants(tx: DbTx, productId: string, variants: ProductVariantInput[]) {
  for (const variant of variants) {
    const [createdVariant] = await tx
      .insert(productVariants)
      .values({
        name: variant.name.trim(),
        productId,
        required: variant.required ?? false,
      })
      .returning({ id: productVariants.id })

    if (variant.options && variant.options.length > 0) {
      await tx.insert(variantOptions).values(
        variant.options.map((opt, idx) => ({
          label: opt.label.trim(),
          priceModifier: opt.priceModifier ?? 0,
          sortOrder: opt.sortOrder ?? idx,
          variantId: createdVariant.id,
        })),
      )
    }
  }
}

async function verifyCategoryBelongsToTenant(
  tx: DbTx,
  tenantId: string,
  categoryId: string,
): Promise<boolean> {
  const [cat] = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.id, categoryId),
        eq(categories.organizationId, tenantId),
        isNull(categories.archivedAt),
      ),
    )
    .limit(1)
  return Boolean(cat)
}

/**
 * Serializes catalog writes of one website so a limit check and the insert that follows it cannot
 * interleave with another request (F-16). `FOR NO KEY UPDATE` does not block the foreign-key checks
 * of the catalog rows themselves.
 */
async function lockTenantForCatalogWrite(tx: DbTx, tenantId: string): Promise<void> {
  await tx
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .for('no key update')
}

/**
 * Products that count toward the plan limit: everything except archived ones (G4).
 */
async function countActiveProducts(tx: DbTx, tenantId: string): Promise<number> {
  const [row] = await tx
    .select({ value: count() })
    .from(products)
    .where(and(eq(products.organizationId, tenantId), ne(products.status, 'archived')))
  return row?.value ?? 0
}

async function countActiveCategories(tx: DbTx, tenantId: string): Promise<number> {
  const [row] = await tx
    .select({ value: count() })
    .from(categories)
    .where(and(eq(categories.organizationId, tenantId), isNull(categories.archivedAt)))
  return row?.value ?? 0
}

type LimitCheck = { count: number; kind: 'limit_reached'; max: number } | { kind: 'ok' }

async function checkProductSlots(
  tx: DbTx,
  tenant: Pick<Tenant, 'id'>,
  entitlements: ReturnType<typeof resolveTenantEntitlements>,
  additional: number,
): Promise<LimitCheck> {
  const current = await countActiveProducts(tx, tenant.id)
  const max = entitlements.capabilities.limits.maxProducts
  return current + additional > max
    ? { count: current, kind: 'limit_reached', max }
    : { kind: 'ok' }
}

/**
 * Slots needed to bring the given archived products back (D-28).
 */
async function checkRestoreSlots(
  tx: DbTx,
  tenant: Tenant,
  entitlements: ReturnType<typeof resolveTenantEntitlements>,
  productIds: string[],
): Promise<LimitCheck> {
  const restoring = await tx
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.organizationId, tenant.id),
        inArray(products.id, productIds),
        eq(products.status, 'archived'),
      ),
    )
  if (restoring.length === 0) return { kind: 'ok' }
  return checkProductSlots(tx, tenant, entitlements, restoring.length)
}

/**
 * Archives the stored variants a product edit replaces, keeping the rows (A5).
 */
async function archiveReplacedVariants(
  tx: DbTx,
  productId: string,
  storedVariants: ActiveVariant[],
  input: ProductVariantInput[] | undefined,
): Promise<void> {
  if (input === undefined || variantsUnchanged(storedVariants, input)) return
  await tx
    .update(productVariants)
    .set({ archivedAt: new Date() })
    .where(and(eq(productVariants.productId, productId), isNull(productVariants.archivedAt)))
  await insertVariants(tx, productId, input)
}

function isRestoringStatusChange(current: ProductStatus, next: ProductStatus | undefined): boolean {
  return current === 'archived' && next !== undefined && next !== 'archived'
}

function productLimitError(t: LocaleTranslator<'catalog'>, check: { count: number; max: number }) {
  return new ActionServerError(
    t('errors.productLimitReached', { count: String(check.count), max: String(check.max) }),
  )
}

/**
 * Rejects writes of plan-restricted product fields (G4). Values that the product already has are
 * allowed, so data from a Trial showcase stays dormant and the edit form keeps working.
 */
function rejectRestrictedProductWrites(
  violations: RestrictedProductField[],
  locale: AppLocale,
): void {
  if (violations.length === 0) return
  const t = createLocaleTranslator(locale, 'catalog')
  const tBilling = createLocaleTranslator(locale, 'billing')
  const promoPlan = tBilling(`tierBadges.${getMinimumTierForFeature('promo') ?? 'pro_basic'}`)
  const marketplacePlan = tBilling(
    `tierBadges.${getMinimumTierForFeature('marketplaceCatalog') ?? 'pro_advanced'}`,
  )
  const promoMessage = t('gating.planRequiredPromo', { plan: promoPlan })
  const marketplaceMessage = t('gating.planRequiredMarketplace', { plan: marketplacePlan })
  const errors: Record<string, { _errors: string[] }> = {}
  for (const field of violations) {
    if (field === 'originalPrice') {
      errors.originalPrice = { _errors: [promoMessage] }
    } else if (field === 'variantPriceModifier') {
      errors.variants = { _errors: [marketplaceMessage] }
    } else {
      errors[field] = { _errors: [marketplaceMessage] }
    }
  }
  returnValidationErrors(
    z.object({
      imageGallery: z.array(z.string()),
      originalPrice: z.number().nullable(),
      specifications: z.array(z.unknown()),
      variants: z.array(z.unknown()),
    }),
    errors,
  )
}

interface ActiveVariant {
  id: string
  name: string
  options: Array<{ label: string; priceModifier: number; sortOrder: number }>
  required: boolean
}

async function loadActiveVariants(tx: DbTx, productId: string): Promise<ActiveVariant[]> {
  const variantRows = await tx
    .select({
      id: productVariants.id,
      name: productVariants.name,
      required: productVariants.required,
    })
    .from(productVariants)
    .where(and(eq(productVariants.productId, productId), isNull(productVariants.archivedAt)))
  if (variantRows.length === 0) return []
  const optionRows = await tx
    .select({
      label: variantOptions.label,
      priceModifier: variantOptions.priceModifier,
      sortOrder: variantOptions.sortOrder,
      variantId: variantOptions.variantId,
    })
    .from(variantOptions)
    .where(
      inArray(
        variantOptions.variantId,
        variantRows.map(row => row.id),
      ),
    )
  return variantRows.map(row => ({
    ...row,
    options: optionRows.filter(option => option.variantId === row.id),
  }))
}

function variantSignature(variant: {
  name: string
  options: ReadonlyArray<{ label: string; priceModifier: number; sortOrder: number }>
  required: boolean
}): string {
  return JSON.stringify([
    variant.name,
    variant.required,
    [...variant.options]
      .map(option => [option.label, option.priceModifier, option.sortOrder] as const)
      .toSorted((a, b) => a[2] - b[2] || a[0].localeCompare(b[0])),
  ])
}

/**
 * Same variants regardless of order: nothing to archive or insert.
 */
function variantsUnchanged(stored: ActiveVariant[], input: ProductVariantInput[]): boolean {
  const normalized = input.map(variant => ({
    name: variant.name.trim(),
    required: variant.required ?? false,
    options: (variant.options ?? []).map((option, idx) => ({
      label: option.label.trim(),
      priceModifier: option.priceModifier ?? 0,
      sortOrder: option.sortOrder ?? idx,
    })),
  }))
  const storedSignatures = stored.map(variantSignature).toSorted()
  const inputSignatures = normalized.map(variantSignature).toSorted()
  return (
    storedSignatures.length === inputSignatures.length &&
    storedSignatures.every((signature, idx) => signature === inputSignatures[idx])
  )
}

function assignProductScalarFields(
  updateValues: Partial<typeof products.$inferInsert>,
  input: UpdateProductInput,
) {
  if (input.name !== undefined) updateValues.name = input.name.trim()
  if (input.sku !== undefined) updateValues.sku = input.sku
  if (input.description !== undefined) updateValues.description = input.description
  if (input.status !== undefined) updateValues.status = input.status
  if (input.basePrice !== undefined) updateValues.basePrice = input.basePrice
  if (input.originalPrice !== undefined) updateValues.originalPrice = input.originalPrice
  if (input.duration !== undefined) updateValues.duration = input.duration
  if (input.categoryId !== undefined) updateValues.categoryId = input.categoryId
  if (input.imageUrl !== undefined) updateValues.imageUrl = input.imageUrl
  if (input.imageStorageKey !== undefined) updateValues.imageStorageKey = input.imageStorageKey
  if (input.imageGallery !== undefined) updateValues.imageGallery = input.imageGallery
  if (input.specifications !== undefined) updateValues.specifications = input.specifications
  if (input.sortOrder !== undefined) updateValues.sortOrder = input.sortOrder
}

function assignProductStockFields(
  updateValues: Partial<typeof products.$inferInsert>,
  input: UpdateProductInput,
  existingStock: number | null,
) {
  if (input.stock === null) {
    updateValues.stock = null
    updateValues.lowStockThreshold = null
    return
  }
  if (input.stock !== undefined) {
    updateValues.stock = input.stock
    if (input.lowStockThreshold !== undefined) {
      updateValues.lowStockThreshold = input.lowStockThreshold
    }
    return
  }
  if (input.lowStockThreshold !== undefined) {
    updateValues.lowStockThreshold = existingStock === null ? null : input.lowStockThreshold
  }
}

function buildProductUpdateValues(
  input: UpdateProductInput,
  existingStock: number | null,
): Partial<typeof products.$inferInsert> {
  const updateValues: Partial<typeof products.$inferInsert> = {
    updatedAt: new Date(),
  }
  assignProductScalarFields(updateValues, input)
  assignProductStockFields(updateValues, input, existingStock)
  return updateValues
}

async function rethrowCategoryPgSlugError(
  actionName: string,
  error: unknown,
  t: LocaleTranslator<'catalog'>,
  conflict: { slug: string | undefined; tenantId: string },
): Promise<never> {
  const pgError = extractPgErrorInfo(error)
  if (pgError.code === '23505') {
    const detailLower = pgError.detail?.toLowerCase() ?? ''
    if (
      pgError.constraint === 'categories_organization_id_slug_idx' ||
      detailLower.includes('slug')
    ) {
      console.error(`[CatalogAction:${actionName}]`, error)
      // The unique slug index is kept as is, so an archived category still owns its slug (A7).
      const [archivedOwner] =
        conflict.slug === undefined
          ? []
          : await db
              .select({ id: categories.id })
              .from(categories)
              .where(
                and(
                  eq(categories.organizationId, conflict.tenantId),
                  eq(categories.slug, conflict.slug),
                  isNotNull(categories.archivedAt),
                ),
              )
              .limit(1)
      const message = archivedOwner
        ? t('errors.categorySlugArchived')
        : t('errors.categorySlugExists')
      returnValidationErrors(z.object({ slug: z.string() }), {
        slug: { _errors: [message] },
      })
    }
  }
  throw error
}

export const createProductCategoryAction = tenantActionClient
  .inputSchema(async () => {
    const locale = await resolveActionLocale()
    return buildCreateCategorySchema(
      createLocaleTranslator(locale, 'catalog'),
      createLocaleTranslator(locale, 'common'),
    )
  })
  .action(async ({ ctx, parsedInput }): Promise<CatalogCategory> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    const entitlements = resolveTenantEntitlements(ctx.tenant)

    const finalSlug = parsedInput.slug ?? (slugifyCategoryName(parsedInput.name) || 'category')

    let created: typeof categories.$inferSelect | { count: number }
    try {
      created = await db.transaction(async tx => {
        await lockTenantForCatalogWrite(tx, ctx.tenant.id)
        const categoryCount = await countActiveCategories(tx, ctx.tenant.id)
        if (!canCreateCategory(entitlements, categoryCount)) {
          return { count: categoryCount }
        }
        const [row] = await tx
          .insert(categories)
          .values({
            name: parsedInput.name,
            organizationId: ctx.tenant.id,
            slug: finalSlug,
            sortOrder: parsedInput.sortOrder ?? 0,
          })
          .returning()
        return row
      })
    } catch (error) {
      throw await rethrowCategoryPgSlugError('createProductCategoryAction', error, t, {
        slug: finalSlug,
        tenantId: ctx.tenant.id,
      })
    }

    if ('count' in created) {
      throw new ActionServerError(
        t('errors.categoryLimitReached', {
          count: String(created.count),
          max: String(entitlements.capabilities.limits.maxCategories),
        }),
      )
    }

    revalidateCatalogPaths(ctx.tenant)

    return toCatalogCategory(created, 0)
  })

export const updateProductCategoryAction = tenantActionClient
  .inputSchema(async () => {
    const locale = await resolveActionLocale()
    return buildUpdateCategorySchema(
      createLocaleTranslator(locale, 'catalog'),
      createLocaleTranslator(locale, 'common'),
    )
  })
  .action(async ({ ctx, parsedInput }): Promise<CatalogCategory> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    const updateValues: Partial<typeof categories.$inferInsert> = {}
    if (parsedInput.name !== undefined) updateValues.name = parsedInput.name
    if (parsedInput.slug !== undefined) updateValues.slug = parsedInput.slug
    if (parsedInput.sortOrder !== undefined) updateValues.sortOrder = parsedInput.sortOrder

    let updated: typeof categories.$inferSelect | undefined
    try {
      updated =
        Object.keys(updateValues).length > 0
          ? (
              await db
                .update(categories)
                .set(updateValues)
                .where(
                  and(
                    eq(categories.id, parsedInput.categoryId),
                    eq(categories.organizationId, ctx.tenant.id),
                  ),
                )
                .returning()
            )[0]
          : (
              await db
                .select()
                .from(categories)
                .where(
                  and(
                    eq(categories.id, parsedInput.categoryId),
                    eq(categories.organizationId, ctx.tenant.id),
                  ),
                )
                .limit(1)
            )[0]
    } catch (error) {
      throw await rethrowCategoryPgSlugError('updateProductCategoryAction', error, t, {
        slug: parsedInput.slug,
        tenantId: ctx.tenant.id,
      })
    }

    if (!updated) {
      throw new ActionServerError(t('errors.categoryNotFound'))
    }

    const [productCountRow] = await db
      .select({ value: count() })
      .from(products)
      .where(
        and(
          eq(products.organizationId, ctx.tenant.id),
          eq(products.categoryId, updated.id),
          ne(products.status, 'archived'),
        ),
      )

    revalidateCatalogPaths(ctx.tenant)

    return toCatalogCategory(updated, productCountRow?.value ?? 0)
  })

export const reorderProductCategoriesAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildReorderProductCategoriesSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<CatalogCategory[]> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    const ids = parsedInput.orderedIds

    const mismatch = await db.transaction(async tx => {
      const existing = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.organizationId, ctx.tenant.id), isNull(categories.archivedAt)))

      const existingIds = new Set(existing.map(cat => cat.id))
      if (existing.length !== ids.length || ids.some(id => !existingIds.has(id))) {
        return true
      }

      const sortOrderCases = sql.join(
        ids.map((id, index) => sql`WHEN ${categories.id} = ${id} THEN CAST(${index} AS integer)`),
        sql` `,
      )

      await tx
        .update(categories)
        .set({
          sortOrder: sql<number>`CASE ${sortOrderCases} ELSE ${categories.sortOrder} END`,
        })
        .where(and(eq(categories.organizationId, ctx.tenant.id), inArray(categories.id, ids)))

      return false
    })

    if (mismatch) {
      returnValidationErrors(z.object({ orderedIds: z.array(z.string()) }), {
        orderedIds: { _errors: [t('errors.invalidCategoryOrder')] },
      })
    }

    const refreshed = await getTenantCategories(ctx.tenant.id, ctx.user.id)
    if (!refreshed) {
      throw new ActionServerError(t('errors.tenantNotFound'))
    }

    revalidateCatalogPaths(ctx.tenant)

    return refreshed
  })

export const archiveProductCategoryAction = tenantActionClient
  .inputSchema(async () => {
    const locale = await resolveActionLocale()
    return buildArchiveCategorySchema(createLocaleTranslator(locale, 'common'))
  })
  .action(async ({ ctx, parsedInput }): Promise<{ success: true }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')

    // Products keep their category_id: the storefront hides the group, restoring brings it back.
    const archived = await db
      .update(categories)
      .set({ archivedAt: new Date() })
      .where(
        and(
          eq(categories.id, parsedInput.categoryId),
          eq(categories.organizationId, ctx.tenant.id),
          isNull(categories.archivedAt),
        ),
      )
      .returning({ id: categories.id })

    if (archived.length === 0) {
      throw new ActionServerError(t('errors.categoryNotFound'))
    }

    revalidateCatalogPaths(ctx.tenant)

    return { success: true }
  })

export const restoreProductCategoryAction = tenantActionClient
  .inputSchema(async () => {
    const locale = await resolveActionLocale()
    return buildArchiveCategorySchema(createLocaleTranslator(locale, 'common'))
  })
  .action(async ({ ctx, parsedInput }): Promise<{ success: true }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    const entitlements = resolveTenantEntitlements(ctx.tenant)

    const result = await db.transaction(async tx => {
      await lockTenantForCatalogWrite(tx, ctx.tenant.id)
      const categoryCount = await countActiveCategories(tx, ctx.tenant.id)
      if (!canCreateCategory(entitlements, categoryCount)) {
        return { count: categoryCount, kind: 'limit_reached' as const }
      }
      const restored = await tx
        .update(categories)
        .set({ archivedAt: null })
        .where(
          and(
            eq(categories.id, parsedInput.categoryId),
            eq(categories.organizationId, ctx.tenant.id),
            isNotNull(categories.archivedAt),
          ),
        )
        .returning({ id: categories.id })
      return restored.length === 0 ? { kind: 'not_found' as const } : { kind: 'restored' as const }
    })

    if (result.kind === 'limit_reached') {
      throw new ActionServerError(
        t('errors.categoryLimitReached', {
          count: String(result.count),
          max: String(entitlements.capabilities.limits.maxCategories),
        }),
      )
    }
    if (result.kind === 'not_found') {
      throw new ActionServerError(t('errors.categoryNotFound'))
    }

    revalidateCatalogPaths(ctx.tenant)

    return { success: true }
  })

function rethrowProductPgError(
  actionName: string,
  error: unknown,
  t: LocaleTranslator<'catalog'>,
): never {
  const pgError = extractPgErrorInfo(error)
  if (pgError.code === '23505') {
    const detailLower = pgError.detail?.toLowerCase() ?? ''
    if (
      pgError.constraint === 'products_org_lower_sku_uidx' ||
      detailLower.includes('sku') ||
      detailLower.includes('lower(')
    ) {
      console.error(`[CatalogAction:${actionName}]`, error)
      const message = t('errors.productSkuExists')
      returnValidationErrors(z.object({ sku: z.string() }), {
        sku: { _errors: [message] },
      })
    }
  }
  if (
    pgError.code === '23503' &&
    (pgError.constraint === 'products_category_id_categories_id_fkey' ||
      pgError.constraint === 'products_category_id_categories_id_fk' ||
      pgError.detail?.includes('category_id'))
  ) {
    console.error(`[CatalogAction:${actionName}]`, error)
    returnValidationErrors(z.object({ categoryId: z.string().nullable() }), {
      categoryId: { _errors: [t('errors.categoryDoesNotExist')] },
    })
  }
  throw error
}

export const createProductAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildCreateProductSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<CatalogProduct> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    const entitlements = resolveTenantEntitlements(ctx.tenant)

    rejectRestrictedProductWrites(
      findRestrictedProductWrites(parsedInput, null, entitlements.capabilities.features),
      ctx.locale,
    )

    let txResult:
      | { count: number; limitReached: true; max: number }
      | { limitReached?: false; missingCategory: true }
      | { limitReached?: false; missingCategory: false; productId: string }
    try {
      txResult = await db.transaction(async tx => {
        await lockTenantForCatalogWrite(tx, ctx.tenant.id)
        // Archived products do not count toward the limit, so an archived row can be created freely.
        if (parsedInput.status !== 'archived') {
          const productCount = await countActiveProducts(tx, ctx.tenant.id)
          if (!canCreateProduct(entitlements, productCount)) {
            return {
              count: productCount,
              limitReached: true as const,
              max: entitlements.capabilities.limits.maxProducts,
            }
          }
        }

        if (parsedInput.categoryId) {
          const ownsCategory = await verifyCategoryBelongsToTenant(
            tx,
            ctx.tenant.id,
            parsedInput.categoryId,
          )
          if (!ownsCategory) {
            return { missingCategory: true as const }
          }
        }

        const normalizedStock = parsedInput.stock === undefined ? null : parsedInput.stock
        const normalizedThreshold =
          normalizedStock === null ? null : (parsedInput.lowStockThreshold ?? null)

        const [createdProduct] = await tx
          .insert(products)
          .values({
            name: parsedInput.name,
            basePrice: parsedInput.basePrice,
            categoryId: parsedInput.categoryId ?? null,
            description: parsedInput.description ?? null,
            duration: parsedInput.duration ?? null,
            imageGallery: parsedInput.imageGallery ?? [],
            imageStorageKey: parsedInput.imageStorageKey ?? null,
            imageUrl: parsedInput.imageUrl ?? null,
            lowStockThreshold: normalizedThreshold,
            organizationId: ctx.tenant.id,
            originalPrice: parsedInput.originalPrice ?? null,
            sku: parsedInput.sku ?? null,
            sortOrder: parsedInput.sortOrder ?? 0,
            specifications: parsedInput.specifications ?? [],
            status: parsedInput.status ?? 'active',
            stock: normalizedStock,
          })
          .returning({ id: products.id })

        if (parsedInput.variants && parsedInput.variants.length > 0) {
          await insertVariants(tx, createdProduct.id, parsedInput.variants)
        }

        return { missingCategory: false as const, productId: createdProduct.id }
      })
    } catch (error) {
      rethrowProductPgError('createProductAction', error, t)
    }

    if (txResult.limitReached) {
      throw productLimitError(t, txResult)
    }
    if (txResult.missingCategory) {
      returnValidationErrors(z.object({ categoryId: z.string().nullable() }), {
        categoryId: { _errors: [t('errors.categoryDoesNotExist')] },
      })
    }

    const created = await getProductById(ctx.tenant.id, ctx.user.id, txResult.productId)
    if (!created) {
      throw new ActionServerError(t('errors.tenantNotFound'))
    }

    revalidateCatalogPaths(ctx.tenant)

    return created
  })

export const updateProductAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildUpdateProductSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<CatalogProduct> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')

    let txResult:
      | { count: number; kind: 'limit_reached'; max: number }
      | { kind: 'invalid_original_price' }
      | { kind: 'missing_category' }
      | { kind: 'not_found' }
      | { kind: 'restricted'; violations: RestrictedProductField[] }
      | {
          after: typeof products.$inferSelect
          before: typeof products.$inferSelect
          kind: 'updated'
        }
    try {
      txResult = await db.transaction(async tx => {
        const [existing] = await tx
          .select()
          .from(products)
          .where(
            and(eq(products.id, parsedInput.productId), eq(products.organizationId, ctx.tenant.id)),
          )
          .limit(1)

        if (!existing) {
          return { kind: 'not_found' as const }
        }

        const entitlements = resolveTenantEntitlements(ctx.tenant)
        const features = entitlements.capabilities.features
        const storedVariants =
          parsedInput.variants === undefined ? [] : await loadActiveVariants(tx, existing.id)
        const violations = findRestrictedProductWrites(
          parsedInput,
          {
            ...existing,
            variants: features.marketplaceCatalog ? [] : storedVariants,
          },
          features,
        )
        if (violations.length > 0) {
          return { kind: 'restricted' as const, violations }
        }

        const effectiveBasePrice =
          parsedInput.basePrice !== undefined ? parsedInput.basePrice : existing.basePrice
        const effectiveOriginalPrice =
          parsedInput.originalPrice !== undefined
            ? parsedInput.originalPrice
            : existing.originalPrice

        if (
          (parsedInput.basePrice !== undefined || parsedInput.originalPrice !== undefined) &&
          effectiveOriginalPrice !== null &&
          effectiveOriginalPrice <= effectiveBasePrice
        ) {
          return { kind: 'invalid_original_price' as const }
        }

        // Restoring through a status change takes a plan slot again (D-28).
        if (isRestoringStatusChange(existing.status, parsedInput.status)) {
          await lockTenantForCatalogWrite(tx, ctx.tenant.id)
          const slots = await checkProductSlots(tx, ctx.tenant, entitlements, 1)
          if (slots.kind === 'limit_reached') {
            return { ...slots, kind: 'limit_reached' as const }
          }
        }

        // A category the product already points to may be archived; only new links are verified.
        if (parsedInput.categoryId && parsedInput.categoryId !== existing.categoryId) {
          const ownsCategory = await verifyCategoryBelongsToTenant(
            tx,
            ctx.tenant.id,
            parsedInput.categoryId,
          )
          if (!ownsCategory) {
            return { kind: 'missing_category' as const }
          }
        }

        const updateValues = buildProductUpdateValues(parsedInput, existing.stock)
        const [updatedRow] = await tx
          .update(products)
          .set(updateValues)
          .where(
            and(eq(products.id, parsedInput.productId), eq(products.organizationId, ctx.tenant.id)),
          )
          .returning()

        await archiveReplacedVariants(
          tx,
          parsedInput.productId,
          storedVariants,
          parsedInput.variants,
        )

        return {
          after: updatedRow,
          before: existing,
          kind: 'updated' as const,
        }
      })
    } catch (error) {
      rethrowProductPgError('updateProductAction', error, t)
    }

    if (txResult.kind === 'not_found') {
      throw new ActionServerError(t('errors.productNotFound'))
    }
    if (txResult.kind === 'limit_reached') {
      throw productLimitError(t, txResult)
    }
    if (txResult.kind === 'restricted') {
      rejectRestrictedProductWrites(txResult.violations, ctx.locale)
      throw new ActionServerError(t('errors.productNotFound'))
    }
    if (txResult.kind === 'invalid_original_price') {
      returnValidationErrors(z.object({ originalPrice: z.number().nullable() }), {
        originalPrice: { _errors: [t('validation.originalPriceMustExceedBase')] },
      })
    }
    if (txResult.kind === 'missing_category') {
      returnValidationErrors(z.object({ categoryId: z.string().nullable() }), {
        categoryId: { _errors: [t('errors.categoryDoesNotExist')] },
      })
    }

    const removedKeys = collectRemovedProductStorageKeys(
      ctx.tenant.id,
      txResult.before,
      txResult.after,
    )
    await deleteProductStorageKeysBestEffort(ctx.tenant.id, removedKeys)

    const updated = await getProductById(ctx.tenant.id, ctx.user.id, parsedInput.productId)
    if (!updated) {
      throw new ActionServerError(t('errors.productNotFound'))
    }

    revalidateCatalogPaths(ctx.tenant, parsedInput.productId)

    return updated
  })

function computeAdjustedStock(
  currentStock: number,
  mode: 'add' | 'set' | 'subtract',
  quantity: number,
): number {
  if (mode === 'set') return quantity
  if (mode === 'add') return currentStock + quantity
  return Math.max(0, currentStock - quantity)
}

async function applyBulkStockUpdate(
  tx: DbTx,
  tenantId: string,
  existingRows: Array<{ id: string; lowStockThreshold: number | null; stock: number | null }>,
  mode: 'add' | 'set' | 'subtract',
  quantity: number,
  now: Date,
) {
  for (const row of existingRows) {
    await tx
      .update(products)
      .set({
        lowStockThreshold: row.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
        stock: computeAdjustedStock(row.stock ?? 0, mode, quantity),
        updatedAt: now,
      })
      .where(and(eq(products.id, row.id), eq(products.organizationId, tenantId)))
  }
}

async function executeBulkUpdateProducts(
  tenant: Tenant,
  parsed: BulkUpdateProductsInput,
  t: LocaleTranslator<'catalog'>,
): Promise<{ updatedCount: number }> {
  const uniqueIds = Array.from(new Set(parsed.productIds))
  const { operation } = parsed

  const txResult = await db.transaction(async tx => {
    const existingRows = await tx
      .select({
        id: products.id,
        lowStockThreshold: products.lowStockThreshold,
        stock: products.stock,
      })
      .from(products)
      .where(and(eq(products.organizationId, tenant.id), inArray(products.id, uniqueIds)))

    if (existingRows.length !== uniqueIds.length) {
      return { kind: 'missing_products' as const }
    }

    const now = new Date()

    if (operation.type === 'status') {
      if (operation.status !== 'archived') {
        await lockTenantForCatalogWrite(tx, tenant.id)
        const slots = await checkRestoreSlots(
          tx,
          tenant,
          resolveTenantEntitlements(tenant),
          uniqueIds,
        )
        if (slots.kind === 'limit_reached') {
          return { ...slots, kind: 'limit_reached' as const }
        }
      }
      await tx
        .update(products)
        .set({ status: operation.status, updatedAt: now })
        .where(and(eq(products.organizationId, tenant.id), inArray(products.id, uniqueIds)))
      return { kind: 'updated' as const, updatedCount: uniqueIds.length }
    }

    if (operation.type === 'category') {
      if (operation.categoryId !== null) {
        const ownsCategory = await verifyCategoryBelongsToTenant(
          tx,
          tenant.id,
          operation.categoryId,
        )
        if (!ownsCategory) {
          return { kind: 'missing_category' as const }
        }
      }

      await tx
        .update(products)
        .set({ categoryId: operation.categoryId, updatedAt: now })
        .where(and(eq(products.organizationId, tenant.id), inArray(products.id, uniqueIds)))
      return { kind: 'updated' as const, updatedCount: uniqueIds.length }
    }

    await applyBulkStockUpdate(tx, tenant.id, existingRows, operation.mode, operation.quantity, now)
    return { kind: 'updated' as const, updatedCount: uniqueIds.length }
  })

  if (txResult.kind === 'missing_products') {
    throw new ActionServerError(t('errors.productsNotFound'))
  }
  if (txResult.kind === 'limit_reached') {
    throw productLimitError(t, txResult)
  }
  if (txResult.kind === 'missing_category') {
    returnValidationErrors(z.object({ categoryId: z.string().nullable() }), {
      _errors: [t('errors.referencedCategoryNotFound')],
      categoryId: { _errors: [t('errors.categoryDoesNotExist')] },
    })
  }

  revalidateCatalogPaths(tenant)

  return { updatedCount: txResult.updatedCount }
}

export const bulkUpdateProductsAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildBulkUpdateProductsSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<{ updatedCount: number }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    return await executeBulkUpdateProducts(ctx.tenant, parsedInput, t)
  })

export const updateStockAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildUpdateStockSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<{ updatedCount: number }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    return await executeBulkUpdateProducts(
      ctx.tenant,
      {
        productIds: parsedInput.productIds,
        operation: {
          type: 'stock',
          mode: parsedInput.mode,
          quantity: parsedInput.quantity,
        },
      },
      t,
    )
  })

async function setProductsArchived(
  tenant: Tenant,
  productIds: string[],
  archived: boolean,
  t: LocaleTranslator<'catalog'>,
): Promise<{ updatedCount: number }> {
  const uniqueIds = Array.from(new Set(productIds))
  const entitlements = resolveTenantEntitlements(tenant)

  const result = await db.transaction(async tx => {
    await lockTenantForCatalogWrite(tx, tenant.id)
    const existing = await tx
      .select({ id: products.id, status: products.status })
      .from(products)
      .where(and(eq(products.organizationId, tenant.id), inArray(products.id, uniqueIds)))

    if (existing.length !== uniqueIds.length) {
      return { kind: 'missing_products' as const }
    }

    const targets = existing.filter(row => (row.status === 'archived') !== archived)
    if (!archived && targets.length > 0) {
      const slots = await checkProductSlots(tx, tenant, entitlements, targets.length)
      if (slots.kind === 'limit_reached') {
        return { ...slots, kind: 'limit_reached' as const }
      }
    }

    // No storage cleanup here: archived products keep their images (A1).
    if (targets.length > 0) {
      await tx
        .update(products)
        .set({ status: archived ? 'archived' : 'active', updatedAt: new Date() })
        .where(
          and(
            eq(products.organizationId, tenant.id),
            inArray(
              products.id,
              targets.map(row => row.id),
            ),
          ),
        )
    }
    return { kind: 'updated' as const, updatedCount: targets.length }
  })

  if (result.kind === 'missing_products') {
    throw new ActionServerError(t('errors.productsNotFound'))
  }
  if (result.kind === 'limit_reached') {
    throw productLimitError(t, result)
  }

  revalidateCatalogPaths(tenant)

  return { updatedCount: result.updatedCount }
}

export const archiveProductsAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildArchiveProductsSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<{ updatedCount: number }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    return await setProductsArchived(ctx.tenant, parsedInput.productIds, true, t)
  })

export const restoreProductsAction = tenantActionClient
  .inputSchema(
    async () => {
      const locale = await resolveActionLocale()
      return buildArchiveProductsSchema(
        createLocaleTranslator(locale, 'catalog'),
        createLocaleTranslator(locale, 'common'),
      )
    },
    { handleValidationErrorsShape: flattenNestedValidationErrors },
  )
  .action(async ({ ctx, parsedInput }): Promise<{ updatedCount: number }> => {
    const t = createLocaleTranslator(ctx.locale, 'catalog')
    return await setProductsArchived(ctx.tenant, parsedInput.productIds, false, t)
  })
