import type { ProductWithVariants } from './catalog'
import type { StorefrontBlock } from './types'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { cacheLife, cacheTag } from 'next/cache'
import crypto from 'node:crypto'
import { cache } from 'react'

import { db } from '@/db'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { tenants } from '@/features/auth/server'
import { DEFAULT_LOCALE, resolveTenantLocale } from '@/lib/i18n/locales'

import { DEFAULT_STOREFRONT_BLOCKS, DEFAULT_STOREFRONT_THEME } from './constants'
import { normalizeStorefrontBlocks } from './engine/normalize'

import 'server-only'

export interface NormalizedStorefrontConfig extends Omit<StorefrontConfig, 'blocks'> {
  blocks: StorefrontBlock[]
}

export interface StorefrontData {
  categories: Category[]
  config: NormalizedStorefrontConfig
  hasPersistedDraftChanges?: boolean
  products: ProductWithVariants[]
  tenant: Tenant
}

export async function getCachedStorefrontLocaleBySlug(slugOrDomain: string): Promise<AppLocale> {
  'use cache'
  cacheLife('minutes')
  cacheTag(`storefront-${slugOrDomain}`)

  if (slugOrDomain === '__placeholder__') {
    return DEFAULT_LOCALE
  }

  const [tenant] = await db
    .select({ defaultLocale: tenants.defaultLocale })
    .from(tenants)
    .where(or(eq(tenants.slug, slugOrDomain), eq(tenants.customDomain, slugOrDomain)))
    .limit(1)

  return resolveTenantLocale(tenant)
}
export interface StorefrontBootstrap {
  defaultLocale: AppLocale
  slug: string
}

export async function getCachedStorefrontBootstrapBySlug(
  slugOrDomain: string,
): Promise<StorefrontBootstrap> {
  'use cache'
  cacheLife('minutes')
  cacheTag(`storefront-${slugOrDomain}`)

  if (slugOrDomain === '__placeholder__') {
    return { defaultLocale: DEFAULT_LOCALE, slug: '__placeholder__' }
  }

  const [tenant] = await db
    .select({ defaultLocale: tenants.defaultLocale, slug: tenants.slug })
    .from(tenants)
    .where(or(eq(tenants.slug, slugOrDomain), eq(tenants.customDomain, slugOrDomain)))
    .limit(1)

  return {
    defaultLocale: resolveTenantLocale(tenant),
    slug: tenant?.slug ?? slugOrDomain,
  }
}

/**
 * Loads complete relational tenant data (tenant, categories, products, variants, options) by slug
 * or custom domain from Neon PostgreSQL via Drizzle.
 *
 * Memoized per request using React.cache to deduplicate calls between generateMetadata and Page
 * RSC.
 */
export const getStorefrontDataBySlug = cache(
  async (slugOrDomain: string): Promise<StorefrontData | null> => {
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(or(eq(tenants.slug, slugOrDomain), eq(tenants.customDomain, slugOrDomain)))
      .limit(1)

    if (!tenant) return null

    const [tenantCategories, tenantProducts, [publishedConfig]] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(and(eq(categories.organizationId, tenant.id), isNull(categories.archivedAt)))
        .orderBy(categories.sortOrder),
      db
        .select()
        .from(products)
        .where(and(eq(products.organizationId, tenant.id), eq(products.status, 'active')))
        .orderBy(products.sortOrder),
      db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
        .limit(1),
    ])

    const normalizedBlocks = publishedConfig
      ? normalizeStorefrontBlocks(publishedConfig.blocks)
      : normalizeStorefrontBlocks(DEFAULT_STOREFRONT_BLOCKS)

    const config: NormalizedStorefrontConfig = publishedConfig
      ? {
          ...publishedConfig,
          blocks: normalizedBlocks,
        }
      : {
          id: crypto.randomUUID(),
          blocks: normalizedBlocks,
          organizationId: tenant.id,
          status: 'published',
          theme: DEFAULT_STOREFRONT_THEME,
          updatedAt: new Date(),
        }

    const productsWithVariants = await loadProductsWithVariants(
      detachArchivedCategories(tenantProducts, tenantCategories),
    )

    return {
      categories: tenantCategories,
      config,
      products: productsWithVariants,
      tenant,
    }
  },
)

/**
 * Products keep their `category_id` when a category is archived. The storefront shows them without
 * a category group, so the reference to a category that is not loaded is dropped here.
 */
function detachArchivedCategories(
  tenantProducts: (typeof products.$inferSelect)[],
  activeCategories: Pick<Category, 'id'>[],
): (typeof products.$inferSelect)[] {
  const activeIds = new Set(activeCategories.map(category => category.id))
  return tenantProducts.map(product =>
    product.categoryId !== null && !activeIds.has(product.categoryId)
      ? { ...product, categoryId: null }
      : product,
  )
}

async function loadProductsWithVariants(
  tenantProducts: (typeof products.$inferSelect)[],
): Promise<ProductWithVariants[]> {
  const productIds = tenantProducts.map(p => p.id)
  let variantsList: (typeof productVariants.$inferSelect)[] = []
  let optionsList: (typeof variantOptions.$inferSelect)[] = []

  if (productIds.length > 0) {
    variantsList = await db
      .select()
      .from(productVariants)
      .where(
        and(inArray(productVariants.productId, productIds), isNull(productVariants.archivedAt)),
      )

    const variantIds = variantsList.map(v => v.id)
    if (variantIds.length > 0) {
      optionsList = await db
        .select()
        .from(variantOptions)
        .where(inArray(variantOptions.variantId, variantIds))
        .orderBy(variantOptions.sortOrder)
    }
  }

  const optionsByVariantId = new Map<string, (typeof variantOptions.$inferSelect)[]>()
  for (const opt of optionsList) {
    const list = optionsByVariantId.get(opt.variantId) || []
    list.push(opt)
    optionsByVariantId.set(opt.variantId, list)
  }

  const variantsByProductId = new Map<
    string,
    (typeof productVariants.$inferSelect & {
      options: (typeof variantOptions.$inferSelect)[]
    })[]
  >()
  for (const v of variantsList) {
    const list = variantsByProductId.get(v.productId) || []
    list.push({
      ...v,
      options: optionsByVariantId.get(v.id) || [],
    })
    variantsByProductId.set(v.productId, list)
  }

  return tenantProducts.map(p => ({
    ...p,
    variants: variantsByProductId.get(p.id) || [],
  }))
}
function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue)
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(record).sort()) {
      const entry = record[key]
      if (entry !== undefined) {
        sorted[key] = canonicalizeJsonValue(entry)
      }
    }
    return sorted
  }
  return value
}

function areStorefrontConfigsEquivalent(
  draftConfig: StorefrontConfig,
  publishedConfig: StorefrontConfig,
): boolean {
  const normalizedDraft = canonicalizeJsonValue({
    blocks: normalizeStorefrontBlocks(draftConfig.blocks),
    theme: draftConfig.theme ?? {},
  })
  const normalizedPublished = canonicalizeJsonValue({
    blocks: normalizeStorefrontBlocks(publishedConfig.blocks),
    theme: publishedConfig.theme ?? {},
  })
  return JSON.stringify(normalizedDraft) === JSON.stringify(normalizedPublished)
}
/**
 * Loads relational tenant data with draft storefront configuration (falling back to published
 * config or default fallback) by slug or custom domain.
 *
 * Memoized per request using React.cache for deduplication.
 */
export const getStorefrontDraftDataBySlug = cache(
  async (slugOrDomain: string): Promise<StorefrontData | null> => {
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(or(eq(tenants.slug, slugOrDomain), eq(tenants.customDomain, slugOrDomain)))
      .limit(1)

    if (!tenant) return null

    const [tenantCategories, tenantProducts, configs] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(and(eq(categories.organizationId, tenant.id), isNull(categories.archivedAt)))
        .orderBy(categories.sortOrder),
      db
        .select()
        .from(products)
        .where(and(eq(products.organizationId, tenant.id), eq(products.status, 'active')))
        .orderBy(products.sortOrder),
      db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, tenant.id),
            inArray(storefrontConfigs.status, ['draft', 'published']),
          ),
        ),
    ])

    const draftConfig = configs.find(c => c.status === 'draft')
    const publishedConfig = configs.find(c => c.status === 'published')

    const activeConfig = draftConfig ?? publishedConfig
    const normalizedBlocks = activeConfig
      ? normalizeStorefrontBlocks(activeConfig.blocks)
      : normalizeStorefrontBlocks(DEFAULT_STOREFRONT_BLOCKS)

    const config: NormalizedStorefrontConfig = activeConfig
      ? {
          ...activeConfig,
          blocks: normalizedBlocks,
        }
      : {
          id: crypto.randomUUID(),
          blocks: normalizedBlocks,
          organizationId: tenant.id,
          status: 'draft',
          theme: DEFAULT_STOREFRONT_THEME,
          updatedAt: new Date(),
        }

    const hasPersistedDraftChanges = !publishedConfig
      ? true
      : !draftConfig
        ? false
        : !areStorefrontConfigsEquivalent(draftConfig, publishedConfig)

    const productsWithVariants = await loadProductsWithVariants(
      detachArchivedCategories(tenantProducts, tenantCategories),
    )

    return {
      categories: tenantCategories,
      config,
      hasPersistedDraftChanges,
      products: productsWithVariants,
      tenant,
    }
  },
)
