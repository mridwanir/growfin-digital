import type { GeneratedSeed, GeneratedWebsiteData } from './schema'
import type { Database } from '@/db'
import type { Tenant } from '@/db/schema/auth'
import type {
  StorefrontBlock,
  StorefrontConfigStatus,
  StorefrontTheme,
} from '@/db/schema/storefront'

import { and, eq } from 'drizzle-orm'
import crypto from 'node:crypto'

import { db } from '@/db'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { tenants } from '@/features/auth/server'
import { DEFAULT_STOREFRONT_BLOCKS } from '@/features/storefront'
import { resolveBusinessTypeForCategory } from '@/lib/config/business-types'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { generateCategorySlug, generateTenantSlug } from './slug'

import 'server-only'

export type DatabaseTransaction = Parameters<Parameters<Database['transaction']>[0]>[0]

export const ROAST_CRAFT_DEFAULTS: StorefrontTheme = {
  fontFamily: 'font-sans',
  layoutId: 'roast-craft',
  themeColor: '#C6936B',
  colorPalette: {
    accent: '#C6936B',
    background: '#FBF8F3',
    foreground: '#110D0A',
    primary: '#110D0A',
    secondary: '#C6936B',
  },
}

export interface HeroCopyInput {
  heroSubtitle?: string
  heroTitle?: string
  tagline?: string
}

export interface DefaultStorefrontConfigRow {
  blocks: StorefrontBlock[]
  status: StorefrontConfigStatus
  theme: StorefrontTheme
}

function buildRoastCraftSections(
  heroTitle?: string,
  heroSubtitle?: string,
  tagline?: string,
): StorefrontBlock[] {
  return DEFAULT_STOREFRONT_BLOCKS.map(block => {
    const baseContent = { ...block.content }
    if (block.type === 'hero') {
      return {
        ...block,
        content: {
          ...baseContent,
          ...(heroTitle ? { title: heroTitle } : {}),
          ...(heroSubtitle ? { subtitle: heroSubtitle } : {}),
        },
      }
    }
    if (block.type === 'storefront_footer') {
      return {
        ...block,
        content: {
          ...baseContent,
          ...(tagline ? { tagline } : {}),
        },
      }
    }
    return {
      ...block,
      content: baseContent,
    }
  })
}

export function buildDefaultStorefrontConfigs(
  heroCopy?: HeroCopyInput,
): [DefaultStorefrontConfigRow, DefaultStorefrontConfigRow] {
  const heroTitle = heroCopy?.heroTitle?.trim() || undefined
  const heroSubtitle = heroCopy?.heroSubtitle?.trim() || undefined
  const tagline = heroCopy?.tagline?.trim() || undefined

  const createTheme = (): StorefrontTheme => ({
    ...ROAST_CRAFT_DEFAULTS,
    colorPalette:
      typeof ROAST_CRAFT_DEFAULTS.colorPalette === 'object' &&
      ROAST_CRAFT_DEFAULTS.colorPalette !== null
        ? { ...ROAST_CRAFT_DEFAULTS.colorPalette }
        : ROAST_CRAFT_DEFAULTS.colorPalette,
  })

  return [
    {
      blocks: buildRoastCraftSections(heroTitle, heroSubtitle, tagline),
      status: 'draft',
      theme: createTheme(),
    },
    {
      blocks: buildRoastCraftSections(heroTitle, heroSubtitle, tagline),
      status: 'published',
      theme: createTheme(),
    },
  ]
}

export interface CatalogSeedResult {
  categories: (typeof categories.$inferSelect)[]
  products: (typeof products.$inferSelect)[]
}

export interface PersistResult extends CatalogSeedResult {
  tenant: Tenant
}

export interface SeedExistingTenantCatalogParams {
  database?: Database
  seed: GeneratedSeed
  tenantId: string
}

export interface SeedExistingTenantCatalogResult extends CatalogSeedResult {
  storefrontUpdated: boolean
}

interface CatalogInsertProductInput {
  basePrice: number
  categoryName?: string
  description?: string | null
  duration?: number | null
  imageGallery?: string[]
  imageUrl?: string | null
  name: string
  originalPrice?: number | null
  sortOrder?: number
  specifications?: Array<{ label: string; value: string }>
  stock?: number | null
  variants?: Array<{
    name: string
    options?: Array<{ label: string; priceModifier?: number; sortOrder?: number }>
    required?: boolean
  }>
}

async function insertCatalogRecords(
  tx: DatabaseTransaction | Database,
  organizationId: string,
  sourceCategories: Array<{ name: string; slug?: string; sortOrder?: number }>,
  sourceProducts: CatalogInsertProductInput[],
): Promise<CatalogSeedResult> {
  const existingCategories = await tx
    .select()
    .from(categories)
    .where(eq(categories.organizationId, organizationId))

  const existingByName = new Map<string, typeof categories.$inferSelect>()
  const usedSlugs = new Set<string>()
  for (const cat of existingCategories) {
    existingByName.set(cat.name.toLowerCase().trim(), cat)
    usedSlugs.add(cat.slug)
  }

  const reusedCategories: (typeof categories.$inferSelect)[] = []
  const categoryValues: Array<{
    name: string
    organizationId: string
    slug: string
    sortOrder: number
  }> = []

  sourceCategories.forEach((cat, idx) => {
    const normalizedName = cat.name.toLowerCase().trim()
    const existing = existingByName.get(normalizedName)
    if (existing) {
      reusedCategories.push(existing)
      return
    }

    const baseSlug = cat.slug || generateCategorySlug(cat.name, idx)
    let uniqueSlug = baseSlug
    let suffix = 1
    while (usedSlugs.has(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${idx + suffix}`
      suffix += 1
    }
    usedSlugs.add(uniqueSlug)

    categoryValues.push({
      name: cat.name,
      organizationId,
      slug: uniqueSlug,
      sortOrder: cat.sortOrder ?? idx,
    })
  })

  const insertedCategories =
    categoryValues.length > 0 ? await tx.insert(categories).values(categoryValues).returning() : []

  const allCategories = [...reusedCategories, ...insertedCategories]
  const categoryMap = new Map<string, string>()
  for (const cat of allCategories) {
    categoryMap.set(cat.name.toLowerCase().trim(), cat.id)
  }

  const defaultCategoryId = allCategories[0]?.id ?? null

  const productsToInsert = sourceProducts.map((prod, idx) => {
    const matchedCategoryId = prod.categoryName
      ? (categoryMap.get(prod.categoryName.toLowerCase().trim()) ?? defaultCategoryId)
      : defaultCategoryId

    return {
      id: crypto.randomUUID(),
      name: prod.name,
      basePrice: prod.basePrice,
      categoryId: matchedCategoryId,
      description: prod.description || null,
      duration: prod.duration ?? null,
      imageGallery: prod.imageGallery ?? [],
      imageUrl: prod.imageUrl ?? null,
      lowStockThreshold: prod.stock !== null && prod.stock !== undefined ? 15 : null,
      organizationId,
      originalPrice: prod.originalPrice ?? null,
      sortOrder: prod.sortOrder ?? idx,
      specifications: prod.specifications ?? [],
      status: 'active' as const,
      stock: prod.stock ?? null,
    }
  })

  const insertedProducts =
    productsToInsert.length > 0
      ? await tx.insert(products).values(productsToInsert).returning()
      : []

  const variantsToInsert: Array<{
    id: string
    name: string
    productId: string
    required: boolean
    sourceOptions?: NonNullable<CatalogInsertProductInput['variants']>[number]['options']
  }> = []

  for (let i = 0; i < sourceProducts.length; i++) {
    const sourceProduct = sourceProducts[i]
    const insertedProduct = productsToInsert[i]

    if (!sourceProduct?.variants?.length || !insertedProduct) {
      continue
    }

    for (const variant of sourceProduct.variants) {
      const variantId = crypto.randomUUID()
      variantsToInsert.push({
        id: variantId,
        name: variant.name,
        productId: insertedProduct.id,
        required: variant.required ?? false,
        sourceOptions: variant.options,
      })
    }
  }

  if (variantsToInsert.length > 0) {
    await tx.insert(productVariants).values(
      variantsToInsert.map(v => ({
        id: v.id,
        name: v.name,
        productId: v.productId,
        required: v.required,
      })),
    )

    const optionsToInsert = variantsToInsert.flatMap(v =>
      (v.sourceOptions ?? []).map((opt, optIdx) => ({
        label: opt.label,
        priceModifier: opt.priceModifier ?? 0,
        sortOrder: opt.sortOrder ?? optIdx,
        variantId: v.id,
      })),
    )

    if (optionsToInsert.length > 0) {
      await tx.insert(variantOptions).values(optionsToInsert)
    }
  }

  return {
    categories: insertedCategories.length > 0 ? insertedCategories : allCategories,
    products: insertedProducts,
  }
}

export async function insertCatalogSeedForTenant(
  tx: DatabaseTransaction | Database,
  organizationId: string,
  seed: GeneratedSeed,
): Promise<CatalogSeedResult> {
  return insertCatalogRecords(
    tx,
    organizationId,
    seed.categories,
    seed.products.map((prod, idx) => ({
      name: prod.name,
      basePrice: prod.basePrice,
      categoryName: prod.categoryName,
      description: prod.description,
      duration: prod.duration,
      originalPrice: prod.originalPrice,
      sortOrder: idx,
      variants: prod.variants,
    })),
  )
}

function applySeedHeroBlock(
  block: StorefrontBlock,
  heroTitle: string,
  heroSubtitle: string,
): { block: StorefrontBlock; changed: boolean } {
  const currentTitle = typeof block.content?.title === 'string' ? block.content.title.trim() : ''
  const currentSubtitle =
    typeof block.content?.subtitle === 'string' ? block.content.subtitle.trim() : ''
  if (currentTitle && currentSubtitle) {
    return { block, changed: false }
  }

  const nextContent = { ...block.content }
  let changed = false
  if (!currentTitle && heroTitle) {
    nextContent.title = heroTitle
    changed = true
  }
  if (!currentSubtitle && heroSubtitle) {
    nextContent.subtitle = heroSubtitle
    changed = true
  }
  return { block: changed ? { ...block, content: nextContent } : block, changed }
}

function applySeedHeroCopyToBlocks(
  existingBlocks: StorefrontBlock[],
  seed: GeneratedSeed,
): { blocks: StorefrontBlock[]; changed: boolean } {
  let changed = false
  const heroTitle = seed.heroTitle.trim()
  const heroSubtitle = seed.heroSubtitle.trim()
  const tagline = seed.tagline.trim()

  const nextBlocks = existingBlocks.map(block => {
    if (block.type === 'hero') {
      const updatedHero = applySeedHeroBlock(block, heroTitle, heroSubtitle)
      if (updatedHero.changed) changed = true
      return updatedHero.block
    }

    if (block.type === 'storefront_footer' || (block.type as string) === 'footer') {
      const currentTagline =
        typeof block.content?.tagline === 'string' ? block.content.tagline.trim() : ''
      if (!currentTagline && tagline) {
        changed = true
        return { ...block, content: { ...block.content, tagline } }
      }
    }

    return block
  })

  return { blocks: nextBlocks, changed }
}

export async function seedExistingTenantCatalog({
  database = db,
  seed,
  tenantId,
}: SeedExistingTenantCatalogParams): Promise<SeedExistingTenantCatalogResult> {
  return database.transaction(async tx => {
    const [existingTenant] = await tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1)

    if (!existingTenant) {
      throw new Error(`Tenant ${tenantId} not found`)
    }

    const existingConfigs = await tx
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, tenantId))

    const defaultConfigs = buildDefaultStorefrontConfigs({
      heroSubtitle: seed.heroSubtitle,
      heroTitle: seed.heroTitle,
      tagline: seed.tagline,
    })

    let storefrontUpdated = false

    for (const defaultConfig of defaultConfigs) {
      const existingConfig = existingConfigs.find(c => c.status === defaultConfig.status)
      if (!existingConfig) {
        await tx.insert(storefrontConfigs).values({
          blocks: defaultConfig.blocks,
          organizationId: tenantId,
          status: defaultConfig.status,
          theme: defaultConfig.theme,
        })
        storefrontUpdated = true
        continue
      }

      const { blocks, changed } = applySeedHeroCopyToBlocks(existingConfig.blocks, seed)
      if (changed) {
        await tx
          .update(storefrontConfigs)
          .set({ blocks, updatedAt: new Date() })
          .where(
            and(
              eq(storefrontConfigs.id, existingConfig.id),
              eq(storefrontConfigs.organizationId, tenantId),
            ),
          )
        storefrontUpdated = true
      }
    }

    const catalog = await insertCatalogSeedForTenant(tx, tenantId, seed)
    return {
      ...catalog,
      storefrontUpdated,
    }
  })
}

function buildHeroOverrides(business: GeneratedWebsiteData['business']): Record<string, unknown> {
  const overrides: Record<string, unknown> = {}
  if (business.heroImageUrl) overrides.heroImageUrl = business.heroImageUrl
  if (business.iconEmoji) overrides.iconEmoji = business.iconEmoji
  if (business.logoUrl) overrides.logoUrl = business.logoUrl
  return overrides
}

function buildGalleryOverrides(
  business: GeneratedWebsiteData['business'],
): Record<string, unknown> {
  const overrides: Record<string, unknown> = {}
  if (business.galleryDescription) overrides.description = business.galleryDescription
  if (business.galleryImages) overrides.images = business.galleryImages
  return overrides
}

function mergeSingleBusinessBlock(
  block: StorefrontBlock,
  business: GeneratedWebsiteData['business'],
): StorefrontBlock {
  switch (block.type as string) {
    case 'hero':
      return { ...block, content: { ...block.content, ...buildHeroOverrides(business) } }
    case 'catalog':
    case 'catalog_grid':
      return business.menuDescription
        ? { ...block, content: { ...block.content, description: business.menuDescription } }
        : block
    case 'gallery':
      return business.galleryDescription || business.galleryImages
        ? { ...block, content: { ...block.content, ...buildGalleryOverrides(business) } }
        : block
    case 'footer':
    case 'storefront_footer':
      return business.socialLinks
        ? { ...block, content: { ...block.content, socialLinks: business.socialLinks } }
        : block
    default:
      return block
  }
}

/**
 * Persists the generated website draft atomically using a Drizzle database transaction. If any
 * insert fails, the transaction rolls back automatically.
 */
export async function persistGeneratedWebsite(
  data: GeneratedWebsiteData,
  database: Database = db,
): Promise<PersistResult> {
  const slug = generateTenantSlug(data.business.name)

  return database.transaction(async tx => {
    // 1. Insert tenant record
    const [insertedTenant] = await tx
      .insert(tenants)
      .values({
        name: data.business.name,
        address: data.business.address || null,
        businessType: resolveBusinessTypeForCategory(data.business.category),
        category: data.business.category,
        city: data.business.city || null,
        defaultLocale: resolveSupportedLocale(data.business.defaultLocale),
        googleMapsUrl: data.business.googleMapsUrl || null,
        logo: data.business.logoUrl || null,
        operatingHours: data.business.operatingHours,
        packageTier: 'trial',
        phone: data.business.phone || null,
        siteActiveUntil: null,
        slug,
        status: 'draft',
      })
      .returning()

    if (!insertedTenant) {
      throw new Error('Failed to insert tenant record')
    }
    // 1b. Batch insert draft and published storefront configs (Roast Craft defaults, no Chrome headings or reviews)
    const business = data.business
    const inputTheme = business.theme || {}

    const defaultConfigs = buildDefaultStorefrontConfigs({
      heroSubtitle: business.tagline || business.heroSubtitle || undefined,
      heroTitle: business.heroTitle || business.name,
      tagline: business.tagline,
    })

    const resolvedTheme: StorefrontTheme = {
      ...ROAST_CRAFT_DEFAULTS,
      colorPalette:
        typeof ROAST_CRAFT_DEFAULTS.colorPalette === 'object' &&
        ROAST_CRAFT_DEFAULTS.colorPalette !== null
          ? { ...ROAST_CRAFT_DEFAULTS.colorPalette }
          : ROAST_CRAFT_DEFAULTS.colorPalette,
      ...(inputTheme.fontFamily ? { fontFamily: inputTheme.fontFamily } : {}),
      ...(inputTheme.layoutId ? { layoutId: inputTheme.layoutId } : {}),
      ...(inputTheme.themeColor ? { themeColor: inputTheme.themeColor } : {}),
      ...(inputTheme.fbType ? { fbType: inputTheme.fbType } : {}),
      ...(inputTheme.heroSecondaryAction
        ? { heroSecondaryAction: inputTheme.heroSecondaryAction }
        : {}),
    }

    await tx.insert(storefrontConfigs).values(
      defaultConfigs.map(cfg => ({
        blocks: cfg.blocks.map(block => mergeSingleBusinessBlock(block, business)),
        organizationId: insertedTenant.id,
        status: cfg.status,
        theme: resolvedTheme,
      })),
    )

    // 2-4. Batch insert categories, products, variants, and variant options
    const catalog = await insertCatalogRecords(
      tx,
      insertedTenant.id,
      data.categories,
      data.products,
    )

    return {
      categories: catalog.categories,
      products: catalog.products,
      tenant: insertedTenant,
    }
  })
}
