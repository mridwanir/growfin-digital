import type {
  Acquisition,
  AnalyticsEvent,
  AnalyticsEventData,
  NewAnalyticsEvent,
} from './analytics'
import type { Tenant } from './auth'
import type { Category, NewCategory, NewProduct, Product } from './catalog'
import type { NewOrder, Order } from './orders'
import type { NewStorefrontConfig, StorefrontConfig } from './storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { getTableColumns } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { analyticsEvents } from './analytics'
import { account, invitation, member, organization, session } from './auth'
import { categories, products } from './catalog'
import * as schemaIndex from './index'
import { orders } from './orders'
import { relations } from './relations'
import { storefrontConfigs } from './storefront'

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
    expect(columns.packageTier.default).toBe('free')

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
  it('updates storefront_configs to reference organizationId with cascade deletion', () => {
    const columns = getTableColumns(storefrontConfigs)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(storefrontConfigs)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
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

  it('updates categories to reference organizationId with cascade deletion', () => {
    const columns = getTableColumns(categories)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(categories)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
    })
    expect(orgFk).toBeDefined()
  })

  it('updates products to reference organizationId with cascade deletion', () => {
    const columns = getTableColumns(products)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(products)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
    })
    expect(orgFk).toBeDefined()
  })

  it('updates orders to reference organizationId and user table in public schema', () => {
    const columns = getTableColumns(orders)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    expect(columns).toHaveProperty('userId')
    expect(columns.userId.dataType).toBe('string')

    const tableConfig = getTableConfig(orders)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
    })
    expect(orgFk).toBeDefined()

    const userFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'user' && fk.onDelete === 'set null'
    })
    expect(userFk).toBeDefined()
  })

  it('updates analytics_events to reference organizationId with cascade deletion', () => {
    const columns = getTableColumns(analyticsEvents)
    expect(columns).toHaveProperty('organizationId')
    expect(columns).not.toHaveProperty('tenantId')
    expect(columns.organizationId.dataType).toBe('string')
    expect(columns.organizationId.notNull).toBe(true)

    const tableConfig = getTableConfig(analyticsEvents)
    const orgFk = tableConfig.foreignKeys.find(fk => {
      const target = getTableConfig(fk.reference().foreignTable).name
      return target === 'organization' && fk.onDelete === 'cascade'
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
    expect(orgRelations).toContain('orders')
    expect(orgRelations).toContain('storefrontConfigs')
    expect(orgRelations).toContain('analyticsEvents')
    expect(orgRelations).toContain('members')
  })

  it('maps storefrontConfigs relation to organization', () => {
    expect(relations).toHaveProperty('storefrontConfigs')
    const configRelations = getRelationKeys('storefrontConfigs')
    expect(configRelations).toContain('organization')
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

  it('removes tenantId runtime monkey patches from orders, analyticsEvents, and storefrontConfigs', () => {
    expect('tenantId' in orders).toBe(false)
    expect('tenantId' in analyticsEvents).toBe(false)
    expect('tenantId' in storefrontConfigs).toBe(false)
  })

  it('exports pure inferred select/insert types and typed JSONB columns on analyticsEvents', () => {
    expectTypeOf<Category>().toEqualTypeOf<typeof categories.$inferSelect>()
    expectTypeOf<NewCategory>().toEqualTypeOf<typeof categories.$inferInsert>()
    expectTypeOf<Product>().toEqualTypeOf<typeof products.$inferSelect>()
    expectTypeOf<NewProduct>().toEqualTypeOf<typeof products.$inferInsert>()
    expectTypeOf<StorefrontConfig>().toEqualTypeOf<typeof storefrontConfigs.$inferSelect>()
    expectTypeOf<NewStorefrontConfig>().toEqualTypeOf<typeof storefrontConfigs.$inferInsert>()
    expectTypeOf<Order>().toEqualTypeOf<typeof orders.$inferSelect>()
    expectTypeOf<NewOrder>().toEqualTypeOf<typeof orders.$inferInsert>()
    expectTypeOf<AnalyticsEvent>().toEqualTypeOf<typeof analyticsEvents.$inferSelect>()
    expectTypeOf<NewAnalyticsEvent>().toEqualTypeOf<typeof analyticsEvents.$inferInsert>()

    expectTypeOf<AnalyticsEvent['acquisition']>().toEqualTypeOf<Acquisition | null>()
    expectTypeOf<AnalyticsEvent['eventData']>().toEqualTypeOf<AnalyticsEventData | null>()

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
