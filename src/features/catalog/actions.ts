'use server'

import type {
  ActionResult,
  BulkUpdateProductsInput,
  CreateCategoryInput,
  CreateProductInput,
  ProductVariantInput,
  SerializedCategory,
  SerializedProduct,
  UpdateCategoryInput,
  UpdateProductInput,
} from './types'
import type { Tenant } from '@/features/auth/server'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { and, count, eq, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { resolveActiveTenantContext, tenants } from '@/features/auth/server'
import { canCreateCategory, canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { DEFAULT_LOCALE, NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import { getProductById, getTenantCatalogCounts, getTenantCategories } from './queries'
import {
  bulkDeleteProductsSchema,
  bulkUpdateProductsSchema,
  CATEGORY_FIELD_MESSAGES,
  createProductCategorySchema,
  createProductSchema,
  DEFAULT_LOW_STOCK_THRESHOLD,
  PRODUCT_FIELD_MESSAGES,
  reorderProductCategoriesSchema,
  slugifyCategoryName,
  updateProductCategorySchema,
  updateProductSchema,
  updateStockSchema,
} from './schemas'
import { serializeCategory } from './serializers'
import {
  collectRemovedProductStorageKeys,
  deleteProductStorageKeysBestEffort,
  extractManagedProductStorageKeys,
} from './storage-cleanup'

import 'server-only'

export type { ActionResult, SerializedCategory, SerializedProduct }

interface AuthenticatedUser {
  id: string
  name?: string | null
  email?: string | null
  [key: string]: unknown
}

interface AuthenticatedMerchant {
  tenant: Tenant
  tenantId: string
  user: AuthenticatedUser
  userId: string
}

async function resolveActionLocale(): Promise<AppLocale> {
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

async function resolveActiveCatalogTenant(
  t: LocaleTranslator<'catalog'>,
): Promise<{ data: AuthenticatedMerchant; success: true } | { error: string; success: false }> {
  const tenantContext = await resolveActiveTenantContext()
  if (tenantContext.status === 'unauthenticated') {
    return { error: t('errors.unauthorized'), success: false }
  }
  if (tenantContext.status === 'no_tenant') {
    return { error: t('errors.tenantNotFound'), success: false }
  }

  let requestedOrgId: string | null = tenantContext.session.session?.activeOrganizationId ?? null

  if (!requestedOrgId) {
    try {
      const cookieStore = await cookies()
      requestedOrgId =
        cookieStore.get('better-auth.active_organization_id')?.value ??
        cookieStore.get('__Secure-better-auth.active_organization_id')?.value ??
        null
    } catch {
      // Ignored outside request context
    }
  }

  if (requestedOrgId && tenantContext.currentTenant.id !== requestedOrgId) {
    return { error: t('errors.tenantNotFound'), success: false }
  }

  return {
    success: true,
    data: {
      tenant: tenantContext.currentTenant,
      tenantId: tenantContext.currentTenant.id,
      user: tenantContext.session.user,
      userId: tenantContext.session.user.id,
    },
  }
}

function validateInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
  rootT: LocaleTranslator,
  fieldMessages?: Record<string, string>,
):
  | { data: T; success: true }
  | { error: string; fieldErrors: Record<string, string[]>; success: false } {
  const parsed = schema.safeParse(input, {
    error: createZodErrorMap(rootT, fieldMessages ? { fieldMessages } : undefined),
  })
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? rootT('catalog.errors.invalidInput'),
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      success: false,
    }
  }
  return { data: parsed.data, success: true }
}

const uuidSchema = z.string().uuid()

function validateEntityId(
  id: unknown,
  field: 'categoryId' | 'productId',
  errorMessage: string,
  rootT: LocaleTranslator,
):
  | { data: string; success: true }
  | { error: string; fieldErrors: Record<string, string[]>; success: false } {
  const parsed = uuidSchema.safeParse(id, {
    error: createZodErrorMap(rootT),
  })
  if (!parsed.success) {
    return {
      error: errorMessage,
      success: false,
      fieldErrors: {
        [field]: [parsed.error.issues[0]?.message ?? rootT('common.validation.invalidUuid')],
      },
    }
  }
  return { data: parsed.data, success: true }
}

interface PgErrorInfo {
  code?: string
  constraint?: string
  detail?: string
}

function readStringProperty(target: object, key: string): string | undefined {
  const value: unknown = Reflect.get(target, key)
  return typeof value === 'string' ? value : undefined
}

function extractPgErrorInfo(error: unknown): PgErrorInfo {
  let current: unknown = error
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    const code = readStringProperty(current, 'code')
    if (code !== undefined) {
      return {
        code,
        constraint: readStringProperty(current, 'constraint'),
        detail: readStringProperty(current, 'detail'),
      }
    }
    current = Reflect.get(current, 'cause')
  }
  return {}
}

function handleCatalogActionError<T>(
  actionName: string,
  error: unknown,
  fallbackMessage: string,
  t: LocaleTranslator<'catalog'>,
): ActionResult<T> {
  console.error(`[CatalogAction:${actionName}]`, error)

  const pgError = extractPgErrorInfo(error)

  if (pgError.code === '23505') {
    const detailLower = pgError.detail?.toLowerCase() ?? ''
    if (
      pgError.constraint === 'products_org_lower_sku_uidx' ||
      detailLower.includes('sku') ||
      detailLower.includes('lower(')
    ) {
      const message = t('errors.productSkuExists')
      return {
        error: message,
        fieldErrors: { sku: [message] },
        success: false,
      }
    }
    if (
      pgError.constraint === 'categories_organization_id_slug_idx' ||
      detailLower.includes('slug')
    ) {
      const message = t('errors.categorySlugExists')
      return {
        error: message,
        fieldErrors: { slug: [message] },
        success: false,
      }
    }
    return { error: t('errors.duplicateRecord'), success: false }
  }

  if (pgError.code === '23503') {
    if (
      pgError.constraint === 'products_category_id_categories_id_fkey' ||
      pgError.constraint === 'products_category_id_categories_id_fk' ||
      pgError.detail?.includes('category_id')
    ) {
      return {
        error: t('errors.referencedCategoryNotFound'),
        fieldErrors: { categoryId: [t('errors.categoryDoesNotExist')] },
        success: false,
      }
    }
    return { error: t('errors.referencedRecordNotFound'), success: false }
  }

  if (pgError.code === '22P02') {
    return { error: t('errors.invalidIdentifier'), success: false }
  }

  return { error: fallbackMessage, success: false }
}

function revalidateCatalogPaths(tenant: Pick<Tenant, 'customDomain' | 'slug'>, productId?: string) {
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/products')
  revalidatePath('/dashboard/products/categories')
  revalidatePath('/dashboard/editor')
  revalidatePath(`/site/${tenant.slug}`)
  revalidatePath(`/preview/${tenant.slug}`)
  if (tenant.customDomain) {
    revalidatePath(`/site/${tenant.customDomain}`)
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
    .where(and(eq(categories.id, categoryId), eq(categories.organizationId, tenantId)))
    .limit(1)
  return Boolean(cat)
}

async function verifyMembership(tenantId: string, userId: string): Promise<boolean> {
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
 * Helper for creating a category for a verified tenant member (e.g., seeding).
 */
export async function createCategory(
  tenantId: string,
  userId: string,
  input: CreateCategoryInput,
): Promise<SerializedCategory | null> {
  if (!(await verifyMembership(tenantId, userId))) {
    return null
  }

  const finalSlug = input.slug?.trim()
    ? slugifyCategoryName(input.slug)
    : slugifyCategoryName(input.name)

  const [created] = await db
    .insert(categories)
    .values({
      name: input.name.trim(),
      organizationId: tenantId,
      slug: finalSlug || 'category',
      sortOrder: input.sortOrder ?? 0,
    })
    .returning()

  return serializeCategory(created, 0)
}

/**
 * Helper for creating a product with variants for a verified tenant member (e.g., seeding).
 */
export async function createProduct(
  tenantId: string,
  userId: string,
  input: CreateProductInput,
): Promise<SerializedProduct | null> {
  if (!(await verifyMembership(tenantId, userId))) {
    return null
  }

  const normalizedStock = input.stock === undefined ? null : input.stock
  const normalizedThreshold = normalizedStock === null ? null : (input.lowStockThreshold ?? null)

  const createdProductId = await db.transaction(async tx => {
    const [createdProduct] = await tx
      .insert(products)
      .values({
        name: input.name.trim(),
        basePrice: input.basePrice,
        categoryId: input.categoryId ?? null,
        description: input.description ?? null,
        duration: input.duration ?? null,
        imageGallery: input.imageGallery ?? [],
        imageStorageKey: input.imageStorageKey ?? null,
        imageUrl: input.imageUrl ?? null,
        lowStockThreshold: normalizedThreshold,
        organizationId: tenantId,
        originalPrice: input.originalPrice ?? null,
        sku: input.sku?.trim() || null,
        sortOrder: input.sortOrder ?? 0,
        specifications: input.specifications ?? [],
        status: input.status ?? 'active',
        stock: normalizedStock,
      })
      .returning({ id: products.id })

    if (input.variants && input.variants.length > 0) {
      await insertVariants(tx, createdProduct.id, input.variants)
    }

    return createdProduct.id
  })

  return getProductById(tenantId, userId, createdProductId)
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

export async function createProductCategoryAction(
  input: unknown,
): Promise<ActionResult<SerializedCategory>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(
      createProductCategorySchema,
      input,
      rootT,
      CATEGORY_FIELD_MESSAGES,
    )
    if (!validation.success) {
      return validation
    }

    const entitlements = resolveTenantEntitlements(auth.data.tenant)
    const { categoryCount } = await getTenantCatalogCounts(auth.data.tenantId)
    if (!canCreateCategory(entitlements, categoryCount)) {
      return {
        success: false,
        error: t('errors.categoryLimitReached', {
          count: String(categoryCount),
          max: String(entitlements.capabilities.maxCategories),
        }),
      }
    }

    const finalSlug =
      validation.data.slug ?? (slugifyCategoryName(validation.data.name) || 'category')

    const [created] = await db
      .insert(categories)
      .values({
        name: validation.data.name,
        organizationId: auth.data.tenantId,
        slug: finalSlug,
        sortOrder: validation.data.sortOrder ?? 0,
      })
      .returning()

    revalidateCatalogPaths(auth.data.tenant)

    return { data: serializeCategory(created, 0), success: true }
  } catch (error) {
    return handleCatalogActionError(
      'createProductCategoryAction',
      error,
      t('errors.createCategoryFailed'),
      t,
    )
  }
}

export async function updateProductCategoryAction(
  categoryId: string,
  input: unknown,
): Promise<ActionResult<SerializedCategory>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const idValidation = validateEntityId(
      categoryId,
      'categoryId',
      rootT('catalog.validation.invalidCategoryId'),
      rootT,
    )
    if (!idValidation.success) {
      return idValidation
    }

    const validation = validateInput(
      updateProductCategorySchema,
      input,
      rootT,
      CATEGORY_FIELD_MESSAGES,
    )
    if (!validation.success) {
      return validation
    }

    const parsedInput: UpdateCategoryInput = validation.data
    const updateValues: Partial<typeof categories.$inferInsert> = {}
    if (parsedInput.name !== undefined) updateValues.name = parsedInput.name
    if (parsedInput.slug !== undefined) updateValues.slug = parsedInput.slug
    if (parsedInput.sortOrder !== undefined) updateValues.sortOrder = parsedInput.sortOrder

    const updated =
      Object.keys(updateValues).length > 0
        ? (
            await db
              .update(categories)
              .set(updateValues)
              .where(
                and(
                  eq(categories.id, idValidation.data),
                  eq(categories.organizationId, auth.data.tenantId),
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
                  eq(categories.id, idValidation.data),
                  eq(categories.organizationId, auth.data.tenantId),
                ),
              )
              .limit(1)
          )[0]

    if (!updated) {
      return { error: t('errors.categoryNotFound'), success: false }
    }

    const [productCountRow] = await db
      .select({ value: count() })
      .from(products)
      .where(
        and(eq(products.organizationId, auth.data.tenantId), eq(products.categoryId, updated.id)),
      )

    revalidateCatalogPaths(auth.data.tenant)

    return {
      data: serializeCategory(updated, productCountRow?.value ?? 0),
      success: true,
    }
  } catch (error) {
    return handleCatalogActionError(
      'updateProductCategoryAction',
      error,
      t('errors.updateCategoryFailed'),
      t,
    )
  }
}

export async function reorderProductCategoriesAction(
  orderedIds: unknown,
): Promise<ActionResult<SerializedCategory[]>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(
      reorderProductCategoriesSchema,
      { orderedIds },
      rootT,
      CATEGORY_FIELD_MESSAGES,
    )
    if (!validation.success) {
      return validation
    }

    const ids = validation.data.orderedIds
    const mismatch = await db.transaction(async tx => {
      const existing = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.organizationId, auth.data.tenantId))

      const existingIds = new Set(existing.map(cat => cat.id))
      if (existing.length !== ids.length || ids.some(id => !existingIds.has(id))) {
        return true
      }

      for (const [index, id] of ids.entries()) {
        await tx
          .update(categories)
          .set({ sortOrder: index })
          .where(and(eq(categories.id, id), eq(categories.organizationId, auth.data.tenantId)))
      }

      return false
    })

    if (mismatch) {
      const message = t('errors.invalidCategoryOrder')
      return {
        error: message,
        fieldErrors: { orderedIds: [message] },
        success: false,
      }
    }

    const refreshed = await getTenantCategories(auth.data.tenantId, auth.data.userId)
    if (!refreshed) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidateCatalogPaths(auth.data.tenant)

    return { data: refreshed, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'reorderProductCategoriesAction',
      error,
      t('errors.reorderCategoriesFailed'),
      t,
    )
  }
}

export async function deleteProductCategoryAction(
  categoryId: string,
): Promise<ActionResult<{ success: true }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const idValidation = validateEntityId(
      categoryId,
      'categoryId',
      rootT('catalog.validation.invalidCategoryId'),
      rootT,
    )
    if (!idValidation.success) {
      return idValidation
    }

    const deleted = await db
      .delete(categories)
      .where(
        and(
          eq(categories.id, idValidation.data),
          eq(categories.organizationId, auth.data.tenantId),
        ),
      )
      .returning({ id: categories.id })

    if (deleted.length === 0) {
      return { error: t('errors.categoryNotFound'), success: false }
    }

    revalidateCatalogPaths(auth.data.tenant)

    return { data: { success: true }, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'deleteProductCategoryAction',
      error,
      t('errors.deleteCategoryFailed'),
      t,
    )
  }
}

export async function createProductAction(
  input: unknown,
): Promise<ActionResult<SerializedProduct>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(createProductSchema, input, rootT, PRODUCT_FIELD_MESSAGES)
    if (!validation.success) {
      return validation
    }

    const entitlements = resolveTenantEntitlements(auth.data.tenant)
    const { productCount } = await getTenantCatalogCounts(auth.data.tenantId)
    if (!canCreateProduct(entitlements, productCount)) {
      return {
        success: false,
        error: t('errors.productLimitReached', {
          count: String(productCount),
          max: String(entitlements.capabilities.maxProducts),
        }),
      }
    }

    const data = validation.data
    const txResult = await db.transaction(async tx => {
      if (data.categoryId) {
        const ownsCategory = await verifyCategoryBelongsToTenant(
          tx,
          auth.data.tenantId,
          data.categoryId,
        )
        if (!ownsCategory) {
          return { missingCategory: true as const }
        }
      }

      const normalizedStock = data.stock === undefined ? null : data.stock
      const normalizedThreshold = normalizedStock === null ? null : (data.lowStockThreshold ?? null)

      const [createdProduct] = await tx
        .insert(products)
        .values({
          name: data.name,
          basePrice: data.basePrice,
          categoryId: data.categoryId ?? null,
          description: data.description ?? null,
          duration: data.duration ?? null,
          imageGallery: data.imageGallery ?? [],
          imageStorageKey: data.imageStorageKey ?? null,
          imageUrl: data.imageUrl ?? null,
          lowStockThreshold: normalizedThreshold,
          organizationId: auth.data.tenantId,
          originalPrice: data.originalPrice ?? null,
          sku: data.sku ?? null,
          sortOrder: data.sortOrder ?? 0,
          specifications: data.specifications ?? [],
          status: data.status ?? 'active',
          stock: normalizedStock,
        })
        .returning({ id: products.id })

      if (data.variants && data.variants.length > 0) {
        await insertVariants(tx, createdProduct.id, data.variants)
      }

      return { missingCategory: false as const, productId: createdProduct.id }
    })

    if (txResult.missingCategory) {
      return {
        error: t('errors.referencedCategoryNotFound'),
        fieldErrors: { categoryId: [t('errors.categoryDoesNotExist')] },
        success: false,
      }
    }

    const created = await getProductById(auth.data.tenantId, auth.data.userId, txResult.productId)
    if (!created) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidateCatalogPaths(auth.data.tenant)

    return { data: created, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'createProductAction',
      error,
      t('errors.createProductFailed'),
      t,
    )
  }
}

export async function updateProductAction(
  productId: string,
  input: unknown,
): Promise<ActionResult<SerializedProduct>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const idValidation = validateEntityId(
      productId,
      'productId',
      rootT('catalog.validation.invalidProductId'),
      rootT,
    )
    if (!idValidation.success) {
      return idValidation
    }

    const validation = validateInput(updateProductSchema, input, rootT, PRODUCT_FIELD_MESSAGES)
    if (!validation.success) {
      return validation
    }

    const data = validation.data
    const txResult = await db.transaction(async tx => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(
          and(eq(products.id, idValidation.data), eq(products.organizationId, auth.data.tenantId)),
        )
        .limit(1)

      if (!existing) {
        return { kind: 'not_found' as const }
      }

      const effectiveBasePrice = data.basePrice !== undefined ? data.basePrice : existing.basePrice
      const effectiveOriginalPrice =
        data.originalPrice !== undefined ? data.originalPrice : existing.originalPrice

      if (
        (data.basePrice !== undefined || data.originalPrice !== undefined) &&
        effectiveOriginalPrice !== null &&
        effectiveOriginalPrice <= effectiveBasePrice
      ) {
        return { kind: 'invalid_original_price' as const }
      }

      if (data.categoryId) {
        const ownsCategory = await verifyCategoryBelongsToTenant(
          tx,
          auth.data.tenantId,
          data.categoryId,
        )
        if (!ownsCategory) {
          return { kind: 'missing_category' as const }
        }
      }

      const updateValues = buildProductUpdateValues(data, existing.stock)
      const [updatedRow] = await tx
        .update(products)
        .set(updateValues)
        .where(
          and(eq(products.id, idValidation.data), eq(products.organizationId, auth.data.tenantId)),
        )
        .returning()

      if (data.variants !== undefined) {
        await tx.delete(productVariants).where(eq(productVariants.productId, idValidation.data))
        await insertVariants(tx, idValidation.data, data.variants)
      }

      return {
        after: updatedRow,
        before: existing,
        kind: 'updated' as const,
      }
    })

    if (txResult.kind === 'not_found') {
      return { error: t('errors.productNotFound'), success: false }
    }
    if (txResult.kind === 'invalid_original_price') {
      const message = rootT('catalog.validation.originalPriceMustExceedBase')
      return {
        error: message,
        fieldErrors: { originalPrice: [message] },
        success: false,
      }
    }
    if (txResult.kind === 'missing_category') {
      return {
        error: t('errors.referencedCategoryNotFound'),
        fieldErrors: { categoryId: [t('errors.categoryDoesNotExist')] },
        success: false,
      }
    }

    const removedKeys = collectRemovedProductStorageKeys(
      auth.data.tenantId,
      txResult.before,
      txResult.after,
    )
    await deleteProductStorageKeysBestEffort(auth.data.tenantId, removedKeys)

    const updated = await getProductById(auth.data.tenantId, auth.data.userId, idValidation.data)
    if (!updated) {
      return { error: t('errors.productNotFound'), success: false }
    }

    revalidateCatalogPaths(auth.data.tenant, idValidation.data)

    return { data: updated, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'updateProductAction',
      error,
      t('errors.updateProductFailed'),
      t,
    )
  }
}

export async function deleteProductAction(
  productId: string,
): Promise<ActionResult<{ success: true }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const idValidation = validateEntityId(
      productId,
      'productId',
      rootT('catalog.validation.invalidProductId'),
      rootT,
    )
    if (!idValidation.success) {
      return idValidation
    }

    const deleted = await db.transaction(async tx => {
      const [row] = await tx
        .delete(products)
        .where(
          and(eq(products.id, idValidation.data), eq(products.organizationId, auth.data.tenantId)),
        )
        .returning({
          id: products.id,
          imageGallery: products.imageGallery,
          imageStorageKey: products.imageStorageKey,
          imageUrl: products.imageUrl,
        })
      return row ?? null
    })

    if (!deleted) {
      return { error: t('errors.productNotFound'), success: false }
    }

    const storageKeys = extractManagedProductStorageKeys(auth.data.tenantId, deleted)
    await deleteProductStorageKeysBestEffort(auth.data.tenantId, storageKeys)

    revalidateCatalogPaths(auth.data.tenant, idValidation.data)

    return { data: { success: true }, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'deleteProductAction',
      error,
      t('errors.deleteProductFailed'),
      t,
    )
  }
}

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
  auth: AuthenticatedMerchant,
  parsed: BulkUpdateProductsInput,
  t: LocaleTranslator<'catalog'>,
): Promise<ActionResult<{ updatedCount: number }>> {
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
      .where(and(eq(products.organizationId, auth.tenantId), inArray(products.id, uniqueIds)))

    if (existingRows.length !== uniqueIds.length) {
      return { kind: 'missing_products' as const }
    }

    const now = new Date()

    if (operation.type === 'status') {
      await tx
        .update(products)
        .set({ status: operation.status, updatedAt: now })
        .where(and(eq(products.organizationId, auth.tenantId), inArray(products.id, uniqueIds)))
      return { kind: 'updated' as const, updatedCount: uniqueIds.length }
    }

    if (operation.type === 'category') {
      if (operation.categoryId !== null) {
        const ownsCategory = await verifyCategoryBelongsToTenant(
          tx,
          auth.tenantId,
          operation.categoryId,
        )
        if (!ownsCategory) {
          return { kind: 'missing_category' as const }
        }
      }

      await tx
        .update(products)
        .set({ categoryId: operation.categoryId, updatedAt: now })
        .where(and(eq(products.organizationId, auth.tenantId), inArray(products.id, uniqueIds)))
      return { kind: 'updated' as const, updatedCount: uniqueIds.length }
    }

    await applyBulkStockUpdate(
      tx,
      auth.tenantId,
      existingRows,
      operation.mode,
      operation.quantity,
      now,
    )
    return { kind: 'updated' as const, updatedCount: uniqueIds.length }
  })
  if (txResult.kind === 'missing_products') {
    return { error: t('errors.productsNotFound'), success: false }
  }
  if (txResult.kind === 'missing_category') {
    return {
      error: t('errors.referencedCategoryNotFound'),
      fieldErrors: { categoryId: [t('errors.categoryDoesNotExist')] },
      success: false,
    }
  }

  revalidateCatalogPaths(auth.tenant)

  return { data: { updatedCount: txResult.updatedCount }, success: true }
}

export async function bulkUpdateProductsAction(
  input: unknown,
): Promise<ActionResult<{ updatedCount: number }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(bulkUpdateProductsSchema, input, rootT, PRODUCT_FIELD_MESSAGES)
    if (!validation.success) {
      return validation
    }

    return await executeBulkUpdateProducts(auth.data, validation.data, t)
  } catch (error) {
    return handleCatalogActionError(
      'bulkUpdateProductsAction',
      error,
      t('errors.bulkUpdateProductsFailed'),
      t,
    )
  }
}

export async function updateStockAction(
  input: unknown,
): Promise<ActionResult<{ updatedCount: number }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(updateStockSchema, input, rootT, PRODUCT_FIELD_MESSAGES)
    if (!validation.success) {
      return validation
    }

    return await executeBulkUpdateProducts(
      auth.data,
      {
        productIds: validation.data.productIds,
        operation: {
          type: 'stock',
          mode: validation.data.mode,
          quantity: validation.data.quantity,
        },
      },
      t,
    )
  } catch (error) {
    return handleCatalogActionError('updateStockAction', error, t('errors.updateStockFailed'), t)
  }
}

export async function bulkDeleteProductsAction(
  productIds: unknown,
): Promise<ActionResult<{ deletedCount: number }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'catalog')

  try {
    const auth = await resolveActiveCatalogTenant(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(
      bulkDeleteProductsSchema,
      { productIds },
      rootT,
      PRODUCT_FIELD_MESSAGES,
    )
    if (!validation.success) {
      return validation
    }

    const uniqueIds = Array.from(new Set(validation.data.productIds))
    const deletedRows = await db.transaction(async tx => {
      const existing = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(eq(products.organizationId, auth.data.tenantId), inArray(products.id, uniqueIds)),
        )

      if (existing.length !== uniqueIds.length) {
        return null
      }

      return tx
        .delete(products)
        .where(
          and(eq(products.organizationId, auth.data.tenantId), inArray(products.id, uniqueIds)),
        )
        .returning({
          id: products.id,
          imageGallery: products.imageGallery,
          imageStorageKey: products.imageStorageKey,
          imageUrl: products.imageUrl,
        })
    })

    if (!deletedRows) {
      return { error: t('errors.productsNotFound'), success: false }
    }

    const allKeys = deletedRows.flatMap(row =>
      extractManagedProductStorageKeys(auth.data.tenantId, row),
    )
    await deleteProductStorageKeysBestEffort(auth.data.tenantId, allKeys)

    revalidateCatalogPaths(auth.data.tenant)

    return { data: { deletedCount: deletedRows.length }, success: true }
  } catch (error) {
    return handleCatalogActionError(
      'bulkDeleteProductsAction',
      error,
      t('errors.bulkDeleteProductsFailed'),
      t,
    )
  }
}
