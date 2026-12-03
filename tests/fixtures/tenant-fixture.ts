import type {
  BusinessType,
  GooglePlaceTypesPayload,
  OperatingHours,
  SubscriptionTier,
  Tenant,
  TenantStatus,
  TransactionIntent,
} from '@/db/schema/auth'
import type {
  BrandingContent,
  StorefrontBlock,
  StorefrontConfig,
  StorefrontSection,
  StorefrontTheme,
  ThemeConfig,
} from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { eq, inArray } from 'drizzle-orm'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { invitation, member, organization, user } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { DEFAULT_STOREFRONT_SECTIONS, DEFAULT_STOREFRONT_THEME } from '@/features/storefront'

export const DEFAULT_TEST_THEME: StorefrontTheme = DEFAULT_STOREFRONT_THEME
export const DEFAULT_TEST_SECTIONS: StorefrontSection[] = DEFAULT_STOREFRONT_SECTIONS

export interface CreateTestTenantOptions {
  id?: string
  name?: string
  address?: string | null
  brandingContent?: BrandingContent
  businessType?: BusinessType | null
  category?: string
  city?: string | null
  customDomain?: string | null
  defaultLocale?: AppLocale
  domainActiveUntil?: Date | null
  fomoExpiresAt?: Date | null
  googleMapsUrl?: string | null
  googlePlaceId?: string | null
  googlePlaceTypes?: GooglePlaceTypesPayload | null
  operatingHours?: OperatingHours
  organizationId?: string | null
  packageTier?: SubscriptionTier | null
  phone?: string | null
  siteActiveUntil?: Date | null
  slug?: string
  status?: TenantStatus
  themeConfig?: ThemeConfig
  transactionIntent?: TransactionIntent
  userId?: string | null
  // Storefront config overrides
  theme?: StorefrontTheme
  sections?: Array<StorefrontBlock | StorefrontSection>
  draftTheme?: StorefrontTheme
  draftSections?: Array<StorefrontBlock | StorefrontSection>
}

export interface TestTenantFixture {
  cleanup: () => Promise<void>
  slug: string
  tenant: Tenant
  tenantId: string
  organizationId: string
  publishedConfig: StorefrontConfig
  draftConfig: StorefrontConfig
}
export async function cleanupTenantRecords(tenantId: string): Promise<void> {
  // Delete in reverse foreign-key dependency order
  await db.delete(storefrontConfigs).where(eq(storefrontConfigs.organizationId, tenantId))
  await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId))
  await db.delete(subscriptionPayments).where(eq(subscriptionPayments.organizationId, tenantId))

  const tenantProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.organizationId, tenantId))
  const productIds = tenantProducts.map(product => product.id)

  if (productIds.length > 0) {
    const variants = await db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(inArray(productVariants.productId, productIds))
    const variantIds = variants.map(variant => variant.id)

    if (variantIds.length > 0) {
      await db.delete(variantOptions).where(inArray(variantOptions.variantId, variantIds))
      await db.delete(productVariants).where(inArray(productVariants.id, variantIds))
    }

    await db.delete(products).where(inArray(products.id, productIds))
  }

  await db.delete(categories).where(eq(categories.organizationId, tenantId))
  await db.delete(invitation).where(eq(invitation.organizationId, tenantId))
  await db.delete(member).where(eq(member.organizationId, tenantId))
  await db.delete(organization).where(eq(organization.id, tenantId))
}

export async function createTestTenant(
  options: CreateTestTenantOptions = {},
): Promise<TestTenantFixture> {
  const uniqueId = crypto.randomUUID()
  const slug = options.slug ?? `test-${uniqueId.slice(0, 8)}`

  const [tenant] = await db
    .insert(organization)
    .values({
      id: options.id ?? uniqueId,
      name: options.name ?? `Store ${uniqueId.slice(0, 8)}`,
      address: options.address ?? null,
      businessType: options.businessType ?? null,
      category: options.category ?? 'Food & Beverage',
      city: options.city ?? null,
      customDomain: options.customDomain ?? null,
      defaultLocale: options.defaultLocale ?? 'id',
      domainActiveUntil: options.domainActiveUntil ?? null,
      googleMapsUrl: options.googleMapsUrl ?? null,
      googlePlaceId: options.googlePlaceId ?? null,
      googlePlaceTypes: options.googlePlaceTypes ?? null,
      operatingHours: options.operatingHours ?? {},
      packageTier: options.packageTier ?? null,
      phone: options.phone ?? null,
      siteActiveUntil: options.siteActiveUntil ?? null,
      slug,
      status: options.status ?? 'published',
      transactionIntent: options.transactionIntent ?? 'direct_order',
    })
    .returning()

  if (options.userId) {
    const [existingUser] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, options.userId))
      .limit(1)
    if (!existingUser) {
      await db.insert(user).values({
        id: options.userId,
        name: 'Test Merchant',
        email: `${options.userId}@growfin.test`,
        emailVerified: true,
      })
    }
    await db.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: tenant.id,
      role: 'owner',
      userId: options.userId,
    })
  }

  const insertedConfigs = await db
    .insert(storefrontConfigs)
    .values([
      {
        organizationId: tenant.id,
        sections: options.sections ?? DEFAULT_TEST_SECTIONS,
        status: 'published',
        theme: options.theme ?? DEFAULT_TEST_THEME,
      },
      {
        organizationId: tenant.id,
        sections: options.draftSections ?? options.sections ?? DEFAULT_TEST_SECTIONS,
        status: 'draft',
        theme: options.draftTheme ?? options.theme ?? DEFAULT_TEST_THEME,
      },
    ])
    .returning()

  const publishedConfig = insertedConfigs.find(c => c.status === 'published')!
  const draftConfig = insertedConfigs.find(c => c.status === 'draft')!

  return {
    draftConfig,
    organizationId: tenant.id,
    publishedConfig,
    slug,
    tenant,
    tenantId: tenant.id,
    cleanup: () => cleanupTenantRecords(tenant.id),
  }
}
