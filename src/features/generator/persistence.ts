import type { GeneratedSeed, GeneratedWebsiteData } from './schema'
import type { Database } from '@/db'
import type { Tenant } from '@/db/schema/auth'
import type {
  StorefrontBlock,
  StorefrontConfigStatus,
  StorefrontSection,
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
  sections: StorefrontBlock[]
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
      sections: buildRoastCraftSections(heroTitle, heroSubtitle, tagline),
      status: 'draft',
      theme: createTheme(),
    },
    {
      sections: buildRoastCraftSections(heroTitle, heroSubtitle, tagline),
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

type EditableStorefrontEntry = StorefrontBlock | StorefrontSection

function applySeedHeroSection(
  section: EditableStorefrontEntry,
  heroTitle: string,
  heroSubtitle: string,
): { changed: boolean; section: EditableStorefrontEntry } {
  const currentTitle =
    typeof section.content?.title === 'string' ? section.content.title.trim() : ''
  const currentSubtitle =
    typeof section.content?.subtitle === 'string' ? section.content.subtitle.trim() : ''
  if (currentTitle && currentSubtitle) {
    return { changed: false, section }
  }

  const nextContent = { ...section.content }
  let changed = false
  if (!currentTitle && heroTitle) {
    nextContent.title = heroTitle
    changed = true
  }
  if (!currentSubtitle && heroSubtitle) {
    nextContent.subtitle = heroSubtitle
    changed = true
  }
  return { changed, section: changed ? { ...section, content: nextContent } : section }
}

function applySeedHeroCopyToSections(
  existingSections: EditableStorefrontEntry[],
  seed: GeneratedSeed,
): { changed: boolean; sections: EditableStorefrontEntry[] } {
  let changed = false
  const heroTitle = seed.heroTitle.trim()
  const heroSubtitle = seed.heroSubtitle.trim()
  const tagline = seed.tagline.trim()

  const nextSections = existingSections.map(section => {
    if (section.type === 'hero') {
      const updatedHero = applySeedHeroSection(section, heroTitle, heroSubtitle)
      if (updatedHero.changed) changed = true
      return updatedHero.section
    }

    if (section.type === 'storefront_footer' || section.type === 'footer') {
      const currentTagline =
        typeof section.content?.tagline === 'string' ? section.content.tagline.trim() : ''
      if (!currentTagline && tagline) {
        changed = true
        return { ...section, content: { ...section.content, tagline } }
      }
    }

    return section
  })

  return { changed, sections: nextSections }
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
          organizationId: tenantId,
          sections: defaultConfig.sections,
          status: defaultConfig.status,
          theme: defaultConfig.theme,
        })
        storefrontUpdated = true
        continue
      }

      const { changed, sections } = applySeedHeroCopyToSections(existingConfig.sections, seed)
      if (changed) {
        await tx
          .update(storefrontConfigs)
          .set({ sections, updatedAt: new Date() })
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

function mergeHeroBrandingContent(
  content: Record<string, unknown>,
  branding: GeneratedWebsiteData['business']['brandingContent'],
): Record<string, unknown> {
  return {
    ...content,
    ...(branding.heroImageUrl ? { heroImageUrl: branding.heroImageUrl } : {}),
    ...(branding.iconEmoji ? { iconEmoji: branding.iconEmoji } : {}),
    ...(branding.logoUrl ? { logoUrl: branding.logoUrl } : {}),
  }
}

function mergeSingleBrandingSection(
  section: EditableStorefrontEntry,
  branding: GeneratedWebsiteData['business']['brandingContent'],
  galleryImages: unknown,
  socialLinks:
    | { facebook?: string; instagram?: string; tiktok?: string; whatsapp?: string }
    | undefined,
): EditableStorefrontEntry {
  if (section.type === 'hero') {
    return { ...section, content: mergeHeroBrandingContent(section.content, branding) }
  }
  if ((section.type === 'catalog_grid' || section.type === 'catalog') && branding.menuDescription) {
    return {
      ...section,
      content: { ...section.content, description: branding.menuDescription },
    }
  }
  if (section.type === 'gallery' && (branding.galleryDescription || galleryImages)) {
    return {
      ...section,
      content: {
        ...section.content,
        ...(branding.galleryDescription ? { description: branding.galleryDescription } : {}),
        ...(galleryImages ? { images: galleryImages } : {}),
      },
    }
  }
  if ((section.type === 'storefront_footer' || section.type === 'footer') && socialLinks) {
    return { ...section, content: { ...section.content, socialLinks } }
  }
  return section
}

function mergeBrandingSections(
  baseSections: EditableStorefrontEntry[],
  branding: GeneratedWebsiteData['business']['brandingContent'],
): EditableStorefrontEntry[] {
  const galleryImages = branding.lookbook || branding.imageGallery || branding.images
  const socialLinks = branding.socialLinks
    ? {
        facebook: branding.socialLinks.facebook?.url,
        instagram: branding.socialLinks.instagram?.url,
        tiktok: branding.socialLinks.tiktok?.url,
        whatsapp: branding.socialLinks.whatsapp?.url,
      }
    : undefined

  return baseSections.map(section =>
    mergeSingleBrandingSection(section, branding, galleryImages, socialLinks),
  )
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
        operatingHours: data.business.operatingHours,
        packageTier: null,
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
    const branding = data.business.brandingContent || {}
    const themeConfig = data.business.themeConfig || {}

    const defaultConfigs = buildDefaultStorefrontConfigs({
      heroSubtitle: branding.tagline || branding.heroSubtitle || undefined,
      heroTitle: branding.heroTitle || data.business.name,
      tagline: branding.tagline,
    })

    const resolvedTheme: StorefrontTheme = {
      ...ROAST_CRAFT_DEFAULTS,
      colorPalette:
        typeof ROAST_CRAFT_DEFAULTS.colorPalette === 'object' &&
        ROAST_CRAFT_DEFAULTS.colorPalette !== null
          ? { ...ROAST_CRAFT_DEFAULTS.colorPalette }
          : ROAST_CRAFT_DEFAULTS.colorPalette,
      ...(themeConfig.fontFamily ? { fontFamily: themeConfig.fontFamily } : {}),
      ...(themeConfig.layoutId ? { layoutId: themeConfig.layoutId } : {}),
      ...(themeConfig.themeColor ? { themeColor: themeConfig.themeColor } : {}),
      ...(themeConfig.fbType ? { fbType: themeConfig.fbType } : {}),
      ...(themeConfig.heroSecondaryAction
        ? { heroSecondaryAction: themeConfig.heroSecondaryAction }
        : {}),
    }

    await tx.insert(storefrontConfigs).values(
      defaultConfigs.map(cfg => ({
        organizationId: insertedTenant.id,
        sections: mergeBrandingSections(cfg.sections, branding),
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
