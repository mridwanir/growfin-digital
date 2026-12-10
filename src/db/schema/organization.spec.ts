import type { z } from 'zod'

import type {
  Acquisition,
  AnalyticsEvent,
  AnalyticsEventData,
  NewAnalyticsEvent,
} from './analytics'
import type {
  BusinessType,
  DailySchedule,
  GooglePlaceTypesPayload,
  OperatingHours,
  SubscriptionTier,
  Tenant,
  TransactionIntent,
} from './auth'
import type {
  Category,
  NewCategory,
  NewProduct,
  Product,
  ProductStatus,
  ProductVariant,
  productVariants,
  SpecificationItem,
  VariantOption,
  variantOptions,
} from './catalog'
import type { NewStorefrontConfig, StorefrontConfig } from './storefront'
import type { NewSubscriptionPayment, SubscriptionPayment } from './subscription-payments'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'
import type { acquisitionSchema, analyticsEventDataSchema } from '@/lib/schemas/analytics'
import type { googlePlaceTypesSchema } from '@/lib/schemas/auth-place-types'
import type { specificationItemSchema } from '@/lib/schemas/catalog'
import type { operatingHoursSchema } from '@/lib/schemas/operating-hours'
import type { StorefrontBlock, StorefrontTheme } from '@/lib/schemas/storefront'
import type { indonesianTimeZoneSchema } from '@/lib/schemas/timezone'

import { getTableColumns } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { analyticsEvents } from './analytics'
import { account, invitation, member, organization, session } from './auth'
import { categories, PRODUCT_STATUSES, products } from './catalog'
import * as schemaIndex from './index'
import { relations } from './relations'
import { storefrontConfigs } from './storefront'
import { subscriptionPayments } from './subscription-payments'

describe('Organization schema definition (Issue 12)', () => {
  it('defines organization table in public schema with Better Auth and custom store columns', () => {
    const tableConfig = getTableConfig(organization)
    expect(tableConfig.name).toBe('organization')
    expect(tableConfig.schema).toBeUndefined() // public schema

    const columns = getTableColumns(organization)

    // Core Better Auth columns
    expect(columns).toHaveProperty('id')
    expect(columns.id.dataType).toBe('string')
    expect(columns.id.primary).toBe(true)

    expect(columns).toHaveProperty('name')
    expect(columns.name.notNull).toBe(true)

    expect(columns).toHaveProperty('slug')
    expect(columns.slug.notNull).toBe(true)
    expect(columns.slug.isUnique).toBe(true)

    expect(columns).toHaveProperty('logo')
    expect(columns).toHaveProperty('metadata')
    expect(columns).toHaveProperty('createdAt')

    // Custom store fields
    expect(columns).toHaveProperty('category')
    expect(columns.category.dataType).toBe('string')

    expect(columns).toHaveProperty('packageTier')
    expect(columns.packageTier.dataType).toBe('string')
    expect(columns.packageTier.notNull).toBe(false)
    expect(columns.packageTier.default).toBe('trial')
    expectTypeOf<Tenant['packageTier']>().toEqualTypeOf<SubscriptionTier | null>()

    expect(columns).toHaveProperty('businessType')
    expect(columns.businessType.dataType).toBe('string')
    expect(columns.businessType.notNull).toBe(false)
    expect(columns.businessType.default).toBeUndefined()
    expectTypeOf<Tenant['businessType']>().toEqualTypeOf<BusinessType | null>()

    expect(columns).toHaveProperty('transactionIntent')
    expect(columns.transactionIntent.dataType).toBe('string')
    expect(columns.transactionIntent.notNull).toBe(true)
    expect(columns.transactionIntent.default).toBe('direct_order')
    expectTypeOf<Tenant['transactionIntent']>().toEqualTypeOf<TransactionIntent>()

    expect(columns).toHaveProperty('customDomain')
    expect(columns.customDomain.isUnique).toBe(true)

    expect(columns).toHaveProperty('defaultLocale')
    expect(columns.defaultLocale.dataType).toBe('string')
    expect(columns.defaultLocale.notNull).toBe(true)
    expect(columns.defaultLocale.default).toBe('id')
    expectTypeOf<Tenant['defaultLocale']>().toEqualTypeOf<AppLocale>()

    expect(columns).toHaveProperty('domainActiveUntil')
    expect(columns).toHaveProperty('siteActiveUntil')

    expect(columns).toHaveProperty('operatingHours')
    expect(columns.operatingHours.dataType).toBe('object json')
    expectTypeOf<Tenant['operatingHours']>().toEqualTypeOf<z.infer<
      typeof operatingHoursSchema
    > | null>()
    expectTypeOf<Tenant['googlePlaceTypes']>().toEqualTypeOf<z.infer<
      typeof googlePlaceTypesSchema
    > | null>()
    expectTypeOf<OperatingHours>().toEqualTypeOf<z.infer<typeof operatingHoursSchema>>()
    expectTypeOf<GooglePlaceTypesPayload>().toEqualTypeOf<z.infer<typeof googlePlaceTypesSchema>>()
    expectTypeOf<keyof DailySchedule>().toEqualTypeOf<'day' | 'open' | 'close' | 'isClosed'>()
    expectTypeOf<keyof OperatingHours>().toEqualTypeOf<'isOpen' | 'raw' | 'schedules'>()
    expect(columns).toHaveProperty('phone')
    expect(columns).toHaveProperty('city')
    expect(columns).toHaveProperty('address')
    expect(columns).toHaveProperty('googleMapsUrl')

    expect(columns).toHaveProperty('status')
    expect(columns.status.dataType).toBe('string')
    expect(columns.status.default).toBe('draft')

    expect(columns).toHaveProperty('updatedAt')
  })

  it('defines member table in public schema referencing organization and user with cascade delete', () => {
    const tableConfig = getTableConfig(member)
    expect(tableConfig.name).toBe('member')
    expect(tableConfig.schema).toBeUndefined()

    const columns = getTableColumns(member)
    expect(columns).toHaveProperty('id')
    expect(columns).toHaveProperty('organizationId')
    expect(columns).toHaveProperty('userId')
    expect(columns).toHaveProperty('role')
    expect(columns).toHaveProperty('createdAt')

    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.userId.dataType).toBe('string')

    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
    })
    expect(orgFk).toBeDefined()

    const userFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'user' && fk.onDelete === 'cascade'
    })
    expect(userFk).toBeDefined()
  })

  it('defines invitation table in public schema referencing organization and user', () => {
    const tableConfig = getTableConfig(invitation)
    expect(tableConfig.name).toBe('invitation')
    expect(tableConfig.schema).toBeUndefined()

    const columns = getTableColumns(invitation)
    expect(columns).toHaveProperty('id')
    expect(columns).toHaveProperty('organizationId')
    expect(columns).toHaveProperty('email')
    expect(columns).toHaveProperty('role')
    expect(columns).toHaveProperty('status')
    expect(columns).toHaveProperty('expiresAt')
    expect(columns).toHaveProperty('inviterId')
    expect(columns).toHaveProperty('createdAt')

    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
    })
    expect(orgFk).toBeDefined()

    const userFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'user' && fk.onDelete === 'cascade'
    })
    expect(userFk).toBeDefined()
  })

  it('extends session table with activeOrganizationId', () => {
    const columns = getTableColumns(session)
    expect(columns).toHaveProperty('activeOrganizationId')
  })
})

describe('Foreign key migration to organizationId (Issue 12)', () => {
  it('updates storefront_configs to reference organizationId with restrict deletion (v1.1.0, K7)', () => {
    const columns = getTableColumns(storefrontConfigs)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(storefrontConfigs)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'restrict'
    })
    expect(orgFk).toBeDefined()

    const orgIdIndex = tableConfig.indexes.find(
      idx => idx.config.name === 'storefront_configs_organization_id_idx',
    )
    expect(orgIdIndex).toBeDefined()

    const orgIdStatusUnique = tableConfig.indexes.find(
      idx => idx.config.name === 'storefront_configs_organization_id_status_idx',
    )
    expect(orgIdStatusUnique).toBeDefined()
    expect(orgIdStatusUnique?.config.unique).toBe(true)
  })

  it('updates categories to reference organizationId with restrict deletion (v1.1.0, K7)', () => {
    const columns = getTableColumns(categories)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(categories)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'restrict'
    })
    expect(orgFk).toBeDefined()
  })

  it('updates products to reference organizationId with restrict deletion (v1.1.0, K7)', () => {
    const columns = getTableColumns(products)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(products)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'restrict'
    })
    expect(orgFk).toBeDefined()
  })

  it('defines subscription_payments referencing organizationId and userId in public schema', () => {
    const columns = getTableColumns(subscriptionPayments)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    expect(columns).toHaveProperty('userId')
    expect(columns.userId.dataType).toBe('string')
    expect(columns.userId.notNull).toBe(false)

    expect(columns).toHaveProperty('paymentKind')
    expect(columns.paymentKind.dataType).toBe('string')
    expect(columns.paymentKind.notNull).toBe(true)
    expect(columns.paymentKind.default).toBe('activation')

    expect(columns).toHaveProperty('snapshotTier')
    expect(columns.snapshotTier.dataType).toBe('string')
    expect(columns.snapshotTier.notNull).toBe(true)

    expect(columns).toHaveProperty('fromTier')
    expect(columns.fromTier.dataType).toBe('string')
    expect(columns.fromTier.notNull).toBe(false)

    expect(columns).toHaveProperty('amount')
    expect(columns.amount.dataType).toBe('number int53')
    expect(columns.amount.notNull).toBe(true)
    expectTypeOf<SubscriptionPayment['amount']>().toEqualTypeOf<number>()

    expect(columns).toHaveProperty('status')
    expect(columns.status.dataType).toBe('string')
    expect(columns.status.notNull).toBe(true)
    expect(columns.status.default).toBe('pending')

    expect(columns).toHaveProperty('paymentMethod')
    expect(columns).toHaveProperty('paymentGatewayRef')
    expect(columns).toHaveProperty('paidAt')
    expect(columns).toHaveProperty('createdAt')
    expect(columns).toHaveProperty('updatedAt')

    const tableConfig = getTableConfig(subscriptionPayments)
    expect(tableConfig.name).toBe('subscription_payments')
    expect(tableConfig.schema).toBeUndefined()

    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'restrict'
    })
    expect(orgFk).toBeDefined()

    const userFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'user' && fk.onDelete === 'set null'
    })
    expect(userFk).toBeDefined()

    const orgIdx = tableConfig.indexes.find(
      idx => idx.config.name === 'subscription_payments_organization_id_idx',
    )
    expect(orgIdx).toBeDefined()

    const userIdx = tableConfig.indexes.find(
      idx => idx.config.name === 'subscription_payments_user_id_idx',
    )
    expect(userIdx).toBeDefined()
  })

  it('updates analytics_events to reference organizationId with restrict deletion (v1.1.0, K7)', () => {
    const columns = getTableColumns(analyticsEvents)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(analyticsEvents)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'restrict'
    })
    expect(orgFk).toBeDefined()
  })
})

describe('Standalone tenants table retirement', () => {
  it('does not export a standalone pgTable tenants table', () => {
    const exportedKeys = Object.keys(schemaIndex)
    // schemaIndex must export organization, member, invitation, storefrontConfigs
    expect(exportedKeys).toContain('organization')
    expect(exportedKeys).toContain('member')
    expect(exportedKeys).toContain('invitation')
    expect(exportedKeys).toContain('storefrontConfigs')

    expect(exportedKeys).not.toContain('tenants')
  })
})

function getRelationKeys(tableName: string): string[] {
  const tableEntry: unknown = Reflect.get(relations, tableName)
  if (typeof tableEntry !== 'object' || tableEntry === null) {
    return []
  }
  const tableRelations: unknown = Reflect.get(tableEntry, 'relations')
  if (typeof tableRelations !== 'object' || tableRelations === null) {
    return []
  }
  return Object.keys(tableRelations)
}

describe('Relations schema mapping (Issue 12)', () => {
  it('maps organization relations to children and members', () => {
    expect(relations).toHaveProperty('organization')
    const orgRelations = getRelationKeys('organization')
    expect(orgRelations).toContain('products')
    expect(orgRelations).toContain('subscriptionPayments')
    expect(orgRelations).toContain('storefrontConfigs')
    expect(orgRelations).toContain('analyticsEvents')
    expect(orgRelations).toContain('members')
  })

  it('maps storefrontConfigs relation to organization', () => {
    expect(relations).toHaveProperty('storefrontConfigs')
    const configRelations = getRelationKeys('storefrontConfigs')
    expect(configRelations).toContain('organization')
  })

  it('maps subscriptionPayments and user relations', () => {
    expect(relations).toHaveProperty('subscriptionPayments')
    const paymentRelations = getRelationKeys('subscriptionPayments')
    expect(paymentRelations).toContain('organization')
    expect(paymentRelations).toContain('user')

    const userRelations = getRelationKeys('user')
    expect(userRelations).toContain('subscriptionPayments')
  })
})

describe('Schema indexes, constraints, and integrity (Issue 21)', () => {
  it('adds missing indexes on session, account, invitation, and unique composite index on member', () => {
    const sessionConfig = getTableConfig(session)
    const sessionUserIdx = sessionConfig.indexes.find(
      idx => idx.config.name === 'session_user_id_idx',
    )
    expect(sessionUserIdx).toBeDefined()
    expect(sessionUserIdx?.config.unique).toBe(false)

    const sessionActiveOrgIdx = sessionConfig.indexes.find(
      idx => idx.config.name === 'session_active_organization_id_idx',
    )
    expect(sessionActiveOrgIdx).toBeDefined()
    expect(sessionActiveOrgIdx?.config.unique).toBe(false)

    const accountConfig = getTableConfig(account)
    const accountUserIdx = accountConfig.indexes.find(
      idx => idx.config.name === 'account_user_id_idx',
    )
    expect(accountUserIdx).toBeDefined()
    expect(accountUserIdx?.config.unique).toBe(false)

    const invitationConfig = getTableConfig(invitation)
    const invitationInviterIdx = invitationConfig.indexes.find(
      idx => idx.config.name === 'invitation_inviter_id_idx',
    )
    expect(invitationInviterIdx).toBeDefined()
    expect(invitationInviterIdx?.config.unique).toBe(false)

    const memberConfig = getTableConfig(member)
    const memberOrgUserUnique = memberConfig.indexes.find(
      idx => idx.config.name === 'member_organization_id_user_id_idx',
    )
    expect(memberOrgUserUnique).toBeDefined()
    expect(memberOrgUserUnique?.config.unique).toBe(true)
  })

  it('adds composite unique index on categories(organization_id, slug)', () => {
    const categoriesConfig = getTableConfig(categories)
    const catOrgSlugUnique = categoriesConfig.indexes.find(
      idx => idx.config.name === 'categories_organization_id_slug_idx',
    )
    expect(catOrgSlugUnique).toBeDefined()
    expect(catOrgSlugUnique?.config.unique).toBe(true)
  })

  it('removes tenantId runtime monkey patches from subscriptionPayments, analyticsEvents, and storefrontConfigs', () => {
    expect('tenantId' in subscriptionPayments).toBe(false)
    expect('tenantId' in analyticsEvents).toBe(false)
    expect('tenantId' in storefrontConfigs).toBe(false)
  })

  it('exports pure inferred select/insert types and typed JSONB columns on analyticsEvents', () => {
    expectTypeOf<Category>().toEqualTypeOf<typeof categories.$inferSelect>()
    expectTypeOf<NewCategory>().toEqualTypeOf<typeof categories.$inferInsert>()
    expectTypeOf<Product>().toEqualTypeOf<typeof products.$inferSelect>()
    expectTypeOf<NewProduct>().toEqualTypeOf<typeof products.$inferInsert>()
    expectTypeOf<ProductVariant>().toEqualTypeOf<typeof productVariants.$inferSelect>()
    expectTypeOf<VariantOption>().toEqualTypeOf<typeof variantOptions.$inferSelect>()
    expectTypeOf<ProductStatus>().toEqualTypeOf<'active' | 'draft' | 'archived'>()
    expectTypeOf<StorefrontConfig>().toEqualTypeOf<typeof storefrontConfigs.$inferSelect>()
    expectTypeOf<NewStorefrontConfig>().toEqualTypeOf<typeof storefrontConfigs.$inferInsert>()
    expectTypeOf<SubscriptionPayment>().toEqualTypeOf<typeof subscriptionPayments.$inferSelect>()
    expectTypeOf<NewSubscriptionPayment>().toEqualTypeOf<typeof subscriptionPayments.$inferInsert>()
    expectTypeOf<AnalyticsEvent>().toEqualTypeOf<typeof analyticsEvents.$inferSelect>()
    expectTypeOf<NewAnalyticsEvent>().toEqualTypeOf<typeof analyticsEvents.$inferInsert>()

    expectTypeOf<AnalyticsEvent['acquisition']>().toEqualTypeOf<Acquisition | null>()
    expectTypeOf<AnalyticsEvent['eventData']>().toEqualTypeOf<AnalyticsEventData | null>()
    expectTypeOf<AnalyticsEvent['acquisition']>().toEqualTypeOf<z.infer<
      typeof acquisitionSchema
    > | null>()
    expectTypeOf<AnalyticsEvent['eventData']>().toEqualTypeOf<z.infer<
      typeof analyticsEventDataSchema
    > | null>()
    expectTypeOf<Product['specifications']>().toEqualTypeOf<SpecificationItem[] | null>()
    expectTypeOf<Product['specifications']>().toEqualTypeOf<Array<
      z.infer<typeof specificationItemSchema>
    > | null>()

    const columns = getTableColumns(analyticsEvents)
    expect(columns.acquisition.dataType).toBe('object json')
    expect(columns.eventData.dataType).toBe('object json')
  })

  it('declares session and account relations and links them to user and organization', () => {
    expect(relations).toHaveProperty('session')
    const sessionRelations = getRelationKeys('session')
    expect(sessionRelations).toContain('user')
    expect(sessionRelations).toContain('activeOrganization')

    expect(relations).toHaveProperty('account')
    const accountRelations = getRelationKeys('account')
    expect(accountRelations).toContain('user')

    const userRelations = getRelationKeys('user')
    expect(userRelations).toContain('sessions')
    expect(userRelations).toContain('accounts')

    const orgRelations = getRelationKeys('organization')
    expect(orgRelations).toContain('sessions')
  })
})

describe('Catalog schema lifecycle, SKU, and lowStockThreshold (Ticket 108)', () => {
  it('replaces products.isActive with three-state status, nullable sku, and lowStockThreshold', () => {
    expect(PRODUCT_STATUSES).toEqual(['active', 'draft', 'archived'])

    const columns = getTableColumns(products)
    expect(columns).not.toHaveProperty('isActive')

    expect(columns).toHaveProperty('status')
    expect(columns.status.dataType).toBe('string')
    expect(columns.status.notNull).toBe(true)
    expect(columns.status.default).toBe('active')
    expectTypeOf<Product['status']>().toEqualTypeOf<ProductStatus>()

    expect(columns).toHaveProperty('sku')
    expect(columns.sku.dataType).toBe('string')
    expect(columns.sku.notNull).toBe(false)
    expectTypeOf<Product['sku']>().toEqualTypeOf<string | null>()

    expect(columns).toHaveProperty('lowStockThreshold')
    expect(columns.lowStockThreshold.dataType).toBe('number int32')
    expect(columns.lowStockThreshold.notNull).toBe(false)
    expectTypeOf<Product['lowStockThreshold']>().toEqualTypeOf<number | null>()

    expect('tenantId' in products).toBe(false)
    expect('tenantId' in categories).toBe(false)
  })

  it('defines partial unique index products_org_lower_sku_uidx on (organization_id, lower(sku))', () => {
    const productsConfig = getTableConfig(products)
    const skuUniqueIdx = productsConfig.indexes.find(
      idx => idx.config.name === 'products_org_lower_sku_uidx',
    )
    expect(skuUniqueIdx).toBeDefined()
    expect(skuUniqueIdx?.config.unique).toBe(true)
    expect(skuUniqueIdx?.config.where).toBeDefined()
  })
})

describe('Storefront schema leaf consolidation (Ticket 208)', () => {
  it('maps storefront_configs.blocks to PostgreSQL sections column with StorefrontBlock[] and StorefrontTheme types', () => {
    const columns = getTableColumns(storefrontConfigs)
    expect(columns).toHaveProperty('blocks')
    expect(columns).not.toHaveProperty('sections')
    expect(columns.blocks.name).toBe('sections')
    expect(columns.blocks.dataType).toBe('object json')
    expect(columns.blocks.notNull).toBe(true)
    expect(columns.blocks.hasDefault).toBe(true)
    expect(columns.blocks.default).toEqual([])

    expect(columns.theme.name).toBe('theme')
    expect(columns.theme.dataType).toBe('object json')
    expect(columns.theme.notNull).toBe(true)
    expect(columns.theme.hasDefault).toBe(true)
    expect(columns.theme.default).toEqual({})

    expectTypeOf<StorefrontConfig['blocks']>().toEqualTypeOf<StorefrontBlock[]>()
    expectTypeOf<StorefrontConfig['theme']>().toEqualTypeOf<StorefrontTheme>()
  })
})

describe('Organization Indonesian Tenant Timezone column (Ticket 211 / ADR-0020)', () => {
  it('adds allowlisted timeZone column defaulting to Asia/Jakarta with check constraint', () => {
    const columns = getTableColumns(organization)
    expect(columns).toHaveProperty('timeZone')
    expect(columns.timeZone.name).toBe('time_zone')
    expect(columns.timeZone.dataType).toBe('string')
    expect(columns.timeZone.notNull).toBe(true)
    expect(columns.timeZone.default).toBe('Asia/Jakarta')
    expectTypeOf<Tenant['timeZone']>().toEqualTypeOf<IndonesianTimeZone>()
    expectTypeOf<Tenant['timeZone']>().toEqualTypeOf<z.infer<typeof indonesianTimeZoneSchema>>()

    const tableConfig = getTableConfig(organization)
    const timeZoneCheck = tableConfig.checks.find(
      chk => chk.name === 'organization_time_zone_check',
    )
    expect(timeZoneCheck).toBeDefined()
  })
})
