'use server'

import type {
  ActionResult,
  Category,
  CreateProductInput,
  ProductVariantInput,
  ProductWithVariants,
  TenantSettings,
  UpdateProductInput,
  UpdateTenantSettingsInput,
} from './types'
import type { OperatingHours } from '@/db/schema/storefront'
import type { Tenant } from '@/features/auth/server'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'

import { db } from '@/db'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import {
  categories,
  PRODUCT_STATUSES,
  products,
  productVariants,
  variantOptions,
} from '@/db/schema/catalog'
import { resolveActiveTenantContext, tenants } from '@/features/auth/server'
import { canCreateCategory, canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { normalizeWaNumber } from '@/features/storefront'
import {
  DEFAULT_LOCALE,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
  SUPPORTED_LOCALES,
} from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import { INDONESIAN_MOBILE_REGEX } from './constants'
import { getProductById, getTenantCatalogCounts, getTenantSettings } from './queries'

import 'server-only'

export type { ActionResult, Category, ProductWithVariants, TenantSettings }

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

async function resolveActiveStore(
  t: LocaleTranslator<'dashboard'>,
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
      error: parsed.error.issues[0]?.message ?? rootT('dashboard.errors.invalidInput'),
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

function handleDashboardActionError<T>(
  actionName: string,
  error: unknown,
  fallbackMessage: string,
  t: LocaleTranslator<'dashboard'>,
): ActionResult<T> {
  console.error(`[DashboardAction:${actionName}]`, error)

  const pgError = extractPgErrorInfo(error)

  if (pgError.code === '23505') {
    if (
      pgError.constraint === 'categories_organization_id_slug_idx' ||
      pgError.detail?.includes('slug')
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

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Executes a targeted row-level update on basic business details without clobbering catalog data or
 * unrelated visual content.
 */
export async function updateTenantSettings(
  tenantId: string,
  userId: string,
  input: UpdateTenantSettingsInput,
) {
  const current = await getTenantSettings(tenantId, userId)
  if (!current) return null

  const updatedOperatingHours: OperatingHours = input.operatingHours
    ? {
        ...(current.operatingHours || {}),
        ...input.operatingHours,
      }
    : current.operatingHours || {}

  const [updated] = await db
    .update(tenants)
    .set({
      name: input.name !== undefined ? input.name : current.name,
      address: input.address !== undefined ? input.address : current.address,
      businessType: input.businessType !== undefined ? input.businessType : current.businessType,
      category: input.category !== undefined ? input.category : current.category,
      city: input.city !== undefined ? input.city : current.city,
      operatingHours: updatedOperatingHours,
      phone: input.phone !== undefined ? input.phone : current.phone,
      updatedAt: new Date(),
      defaultLocale:
        input.defaultLocale !== undefined ? input.defaultLocale : current.defaultLocale,
      transactionIntent:
        input.transactionIntent !== undefined ? input.transactionIntent : current.transactionIntent,
    })
    .where(eq(tenants.id, tenantId))
    .returning()
  return updated ?? null
}

/**
 * Creates a category under a tenant.
 */
export async function createCategory(
  tenantId: string,
  userId: string,
  input: { name: string; slug?: string; sortOrder?: number },
) {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return null

  const finalSlug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name)

  const [created] = await db
    .insert(categories)
    .values({
      name: input.name.trim(),
      organizationId: tenantId,
      slug: finalSlug || 'category',
      sortOrder: input.sortOrder ?? 0,
    })
    .returning()

  return {
    ...created,
    tenantId: created.organizationId,
  }
}

/**
 * Updates a category under a tenant.
 */
export async function updateCategory(
  tenantId: string,
  userId: string,
  categoryId: string,
  input: { name?: string; slug?: string; sortOrder?: number },
) {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return null

  const updateValues: Record<string, unknown> = {}
  if (input.name !== undefined) updateValues.name = input.name.trim()
  if (input.slug !== undefined) updateValues.slug = slugify(input.slug)
  if (input.sortOrder !== undefined) updateValues.sortOrder = input.sortOrder

  const [updated] = await db
    .update(categories)
    .set(updateValues)
    .where(and(eq(categories.id, categoryId), eq(categories.organizationId, tenantId)))
    .returning()
  return updated ? { ...updated, tenantId: updated.organizationId } : null
}

/**
 * Deletes a category under a tenant.
 */
export async function deleteCategory(tenantId: string, userId: string, categoryId: string) {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return false

  const result = await db
    .delete(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.organizationId, tenantId)))
    .returning({ id: categories.id })
  return result.length > 0
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function insertVariants(tx: DbTx, productId: string, variants: ProductVariantInput[]) {
  for (const v of variants) {
    const [createdVariant] = await tx
      .insert(productVariants)
      .values({
        name: v.name.trim(),
        productId,
        required: v.required ?? false,
      })
      .returning({ id: productVariants.id })

    if (v.options && v.options.length > 0) {
      const optionValues = v.options.map((opt, idx) => ({
        label: opt.label.trim(),
        priceModifier: opt.priceModifier ?? 0,
        sortOrder: opt.sortOrder ?? idx,
        variantId: createdVariant.id,
      }))
      await tx.insert(variantOptions).values(optionValues)
    }
  }
}

function buildProductUpdateValues(input: UpdateProductInput): Record<string, unknown> {
  const updateValues: Record<string, unknown> = {
    updatedAt: new Date(),
  }
  if (input.name !== undefined) updateValues.name = input.name.trim()
  if (input.description !== undefined) updateValues.description = input.description
  if (input.basePrice !== undefined) updateValues.basePrice = input.basePrice
  if (input.originalPrice !== undefined) updateValues.originalPrice = input.originalPrice
  if (input.stock !== undefined) updateValues.stock = input.stock
  if (input.categoryId !== undefined) updateValues.categoryId = input.categoryId
  if (input.imageUrl !== undefined) updateValues.imageUrl = input.imageUrl
  if (input.imageStorageKey !== undefined) updateValues.imageStorageKey = input.imageStorageKey
  if (input.imageGallery !== undefined) updateValues.imageGallery = input.imageGallery
  if (input.status !== undefined) updateValues.status = input.status
  if (input.sortOrder !== undefined) updateValues.sortOrder = input.sortOrder
  if (input.duration !== undefined) updateValues.duration = input.duration
  return updateValues
}

/**
 * Creates a product and its variants/options in an atomic transaction.
 */
export async function createProduct(
  tenantId: string,
  userId: string,
  input: CreateProductInput,
): Promise<ProductWithVariants | null> {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return null

  const createdProductId = await db.transaction(async tx => {
    const [createdProduct] = await tx
      .insert(products)
      .values({
        name: input.name.trim(),
        basePrice: input.basePrice,
        categoryId: input.categoryId,
        description: input.description,
        duration: input.duration,
        imageGallery: input.imageGallery ?? [],
        imageStorageKey: input.imageStorageKey,
        imageUrl: input.imageUrl,
        organizationId: tenantId,
        originalPrice: input.originalPrice,
        sortOrder: input.sortOrder ?? 0,
        status: input.status ?? 'active',
        stock: input.stock,
      })
      .returning({ id: products.id })
    if (input.variants && input.variants.length > 0) {
      await insertVariants(tx, createdProduct.id, input.variants)
    }

    return createdProduct.id
  })

  return getProductById(tenantId, userId, createdProductId)
}

/**
 * Updates a product and atomically synchronizes variants/options if provided.
 */
export async function updateProduct(
  tenantId: string,
  userId: string,
  productId: string,
  input: UpdateProductInput,
): Promise<ProductWithVariants | null> {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return null

  const existingProduct = await getProductById(tenantId, userId, productId)
  if (!existingProduct) return null

  await db.transaction(async tx => {
    const updateValues = buildProductUpdateValues(input)

    await tx
      .update(products)
      .set(updateValues)
      .where(and(eq(products.id, productId), eq(products.organizationId, tenantId)))
    if (input.variants !== undefined) {
      await tx.delete(productVariants).where(eq(productVariants.productId, productId))
      await insertVariants(tx, productId, input.variants)
    }
  })

  return getProductById(tenantId, userId, productId)
}

/**
 * Deletes a product under a tenant.
 */
export async function deleteProduct(tenantId: string, userId: string, productId: string) {
  const tenant = await getTenantSettings(tenantId, userId)
  if (!tenant) return false

  const result = await db
    .delete(products)
    .where(and(eq(products.id, productId), eq(products.organizationId, tenantId)))
    .returning({ id: products.id })
  return result.length > 0
}

const dailyScheduleSchema = z.object({
  close: z.string(),
  closed: z.boolean().optional(),
  day: z.string(),
  open: z.string(),
})

const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().nullable().optional(),
  businessType: z.enum(BUSINESS_TYPES).nullable().optional(),
  category: z.string().trim().min(1).max(120).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  defaultLocale: z.enum(SUPPORTED_LOCALES).optional(),
  transactionIntent: z.enum(TRANSACTION_INTENTS).optional(),
  operatingHours: z
    .object({
      closeTime: z.string().optional(),
      isOpen: z.boolean().optional(),
      openTime: z.string().optional(),
      raw: z.string().optional(),
      schedules: z.array(dailyScheduleSchema).optional(),
    })
    .optional(),
  phone: z
    .string()
    .nullable()
    .optional()
    .transform(value => {
      if (value === undefined) return undefined
      if (value === null) return null
      const trimmed = value.trim()
      if (!trimmed) return null
      return normalizeWaNumber(trimmed)
    })
    .refine(value => value === undefined || value === null || INDONESIAN_MOBILE_REGEX.test(value), {
      params: { i18nKey: 'dashboard.errors.invalidPhone' },
    }),
})

const CATEGORY_FIELD_MESSAGES: Record<string, string> = {
  name: 'catalog.validation.categoryNameRequired',
  'name.too_small': 'catalog.validation.categoryNameRequired',
}

const PRODUCT_FIELD_MESSAGES: Record<string, string> = {
  name: 'catalog.validation.productNameRequired',
  basePrice: 'catalog.validation.basePriceNonNegative',
  'basePrice.too_small': 'catalog.validation.basePriceNonNegative',
  'name.too_small': 'catalog.validation.productNameRequired',
}

const createCategorySchema = z.object({
  name: z.string().min(1),
  slug: z.string().optional(),
  sortOrder: z.number().int().optional(),
})
const createProductCategorySchema = createCategorySchema

const updateCategorySchema = z.object({
  name: z.string().min(1).optional(),
  slug: z.string().optional(),
  sortOrder: z.number().int().optional(),
})
const updateProductCategorySchema = updateCategorySchema

const variantOptionSchema = z.object({
  label: z.string().min(1),
  priceModifier: z.number().int().default(0),
  sortOrder: z.number().int().optional(),
})

const variantSchema = z.object({
  name: z.string().min(1),
  options: z.array(variantOptionSchema).min(1),
  required: z.boolean().default(false),
})

const createProductSchema = z.object({
  name: z.string().min(1),
  basePrice: z.number().int().min(0),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().nullable().optional(),
  duration: z.number().int().nullable().optional(),
  imageGallery: z.array(z.string()).optional(),
  imageStorageKey: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  originalPrice: z.number().int().nullable().optional(),
  sortOrder: z.number().int().optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  stock: z.number().int().nullable().optional(),
  variants: z.array(variantSchema).optional(),
})

const updateProductSchema = z.object({
  name: z.string().min(1).optional(),
  basePrice: z.number().int().min(0).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().nullable().optional(),
  duration: z.number().int().nullable().optional(),
  imageGallery: z.array(z.string()).optional(),
  imageStorageKey: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  originalPrice: z.number().int().nullable().optional(),
  sortOrder: z.number().int().optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  stock: z.number().int().nullable().optional(),
  variants: z.array(variantSchema).optional(),
})

export async function updateTenantSettingsAction(
  input: unknown,
): Promise<ActionResult<TenantSettings>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(updateSettingsSchema, input, rootT)
    if (!validation.success) {
      return validation
    }

    const updated = await updateTenantSettings(
      auth.data.tenantId,
      auth.data.userId,
      validation.data,
    )
    if (!updated) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/settings')
    revalidatePath(`/site/${updated.slug}`)
    revalidatePath(`/preview/${updated.slug}`)
    if (updated.customDomain) {
      revalidatePath(`/site/${updated.customDomain}`)
    }
    return { data: updated, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'updateTenantSettingsAction',
      error,
      t('errors.updateSettingsFailed'),
      t,
    )
  }
}

export async function createProductCategoryAction(input: unknown): Promise<ActionResult<Category>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const created = await createCategory(auth.data.tenantId, auth.data.userId, validation.data)
    if (!created) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: created, success: true }
  } catch (error) {
    return handleDashboardActionError(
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
): Promise<ActionResult<Category>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const updated = await updateCategory(
      auth.data.tenantId,
      auth.data.userId,
      idValidation.data,
      validation.data,
    )
    if (!updated) {
      return { error: t('errors.categoryNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: updated, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'updateProductCategoryAction',
      error,
      t('errors.updateCategoryFailed'),
      t,
    )
  }
}

export async function deleteProductCategoryAction(
  categoryId: string,
): Promise<ActionResult<{ success: true }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const deleted = await deleteCategory(auth.data.tenantId, auth.data.userId, idValidation.data)
    if (!deleted) {
      return { error: t('errors.categoryNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: { success: true }, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'deleteProductCategoryAction',
      error,
      t('errors.deleteCategoryFailed'),
      t,
    )
  }
}

export async function createProductAction(
  input: unknown,
): Promise<ActionResult<ProductWithVariants>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const created = await createProduct(auth.data.tenantId, auth.data.userId, validation.data)
    if (!created) {
      return { error: t('errors.tenantNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: created, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'createProductAction',
      error,
      t('errors.createProductFailed'),
      t,
    )
  }
}

export async function deleteProductAction(
  productId: string,
): Promise<ActionResult<{ success: true }>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const deleted = await deleteProduct(auth.data.tenantId, auth.data.userId, idValidation.data)
    if (!deleted) {
      return { error: t('errors.productNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: { success: true }, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'deleteProductAction',
      error,
      t('errors.deleteProductFailed'),
      t,
    )
  }
}

export async function updateProductAction(
  productId: string,
  input: unknown,
): Promise<ActionResult<ProductWithVariants>> {
  const locale = await resolveActionLocale()
  const rootT = createLocaleTranslator(locale)
  const t = createLocaleTranslator(locale, 'dashboard')

  try {
    const auth = await resolveActiveStore(t)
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

    const updated = await updateProduct(
      auth.data.tenantId,
      auth.data.userId,
      idValidation.data,
      validation.data,
    )
    if (!updated) {
      return { error: t('errors.productNotFound'), success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/products')

    return { data: updated, success: true }
  } catch (error) {
    return handleDashboardActionError(
      'updateProductAction',
      error,
      t('errors.updateProductFailed'),
      t,
    )
  }
}
