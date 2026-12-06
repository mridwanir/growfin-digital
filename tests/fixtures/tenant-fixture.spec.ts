import type { TestTenantFixture } from './tenant-fixture'

import { eq, inArray } from 'drizzle-orm'
import crypto from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { invitation, member, organization as tenants, user } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { subscriptionPayments } from '@/db/schema/subscription-payments'

import { createTestTenant, DEFAULT_TEST_BLOCKS, DEFAULT_TEST_THEME } from './tenant-fixture'

describe('createTestTenant fixture', () => {
  let fixture: TestTenantFixture | null = null
  let createdUserId: string | null = null

  afterEach(async () => {
    if (fixture) {
      await fixture.cleanup()
      fixture = null
    }
    if (createdUserId) {
      await db.delete(user).where(eq(user.id, createdUserId))
      createdUserId = null
    }
  })

  it('seeds baseline published and draft storefront configurations for a tenant', async () => {
    fixture = await createTestTenant()

    expect(fixture.tenant).toBeDefined()
    expect(fixture.tenantId).toBe(fixture.tenant.id)
    expect(fixture.tenant.packageTier).toBeNull()
    expect(fixture.tenant.defaultLocale).toBe('id')
    expect(fixture.publishedConfig).toBeDefined()
    expect(fixture.publishedConfig.status).toBe('published')
    expect(fixture.publishedConfig.organizationId).toBe(fixture.tenantId)
    expect(fixture.publishedConfig.theme).toEqual(DEFAULT_TEST_THEME)
    expect(fixture.publishedConfig.blocks).toEqual(DEFAULT_TEST_BLOCKS)

    expect(fixture.draftConfig).toBeDefined()
    expect(fixture.draftConfig.status).toBe('draft')
    expect(fixture.draftConfig.organizationId).toBe(fixture.tenantId)
    expect(fixture.draftConfig.theme).toEqual(DEFAULT_TEST_THEME)
    expect(fixture.draftConfig.blocks).toEqual(DEFAULT_TEST_BLOCKS)

    // Verify records exist in DB
    const configsInDb = await db
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, fixture.tenantId))

    expect(configsInDb).toHaveLength(2)
    const publishedInDb = configsInDb.find(c => c.status === 'published')
    const draftInDb = configsInDb.find(c => c.status === 'draft')
    expect(publishedInDb).toBeDefined()
    expect(draftInDb).toBeDefined()
  })

  it('accepts storefront config overrides for theme and blocks', async () => {
    const customTheme = {
      fontFamily: 'font-serif',
      layoutId: 'compact',
      themeColor: '#123456',
    }
    const customBlocks = [
      {
        id: 'sec-custom-hero',
        type: 'hero' as const,
        content: { title: 'Custom Store' },
        isVisible: true,
        region: 'sections' as const,
        sortOrder: 1,
      },
    ]
    const customDraftTheme = {
      fontFamily: 'font-mono',
      layoutId: 'modern',
      themeColor: '#654321',
    }
    const customDraftBlocks = [
      {
        id: 'sec-draft-hero',
        type: 'hero' as const,
        content: { title: 'Draft Custom Store' },
        isVisible: false,
        region: 'sections' as const,
        sortOrder: 1,
      },
    ]

    fixture = await createTestTenant({
      blocks: customBlocks,
      draftBlocks: customDraftBlocks,
      draftTheme: customDraftTheme,
      theme: customTheme,
    })

    expect(fixture.publishedConfig.theme).toEqual(customTheme)
    expect(fixture.publishedConfig.blocks).toEqual(customBlocks)
    expect(fixture.draftConfig.theme).toEqual(customDraftTheme)
    expect(fixture.draftConfig.blocks).toEqual(customDraftBlocks)
  })

  it('cleanup removes all dependent child records across catalog, analytics, billing, auth, and storefront_configs in reverse FK order', async () => {
    createdUserId = crypto.randomUUID()
    fixture = await createTestTenant({ userId: createdUserId })
    const tenantId = fixture.tenantId

    const [category] = await db
      .insert(categories)
      .values({
        name: 'Kopi',
        organizationId: tenantId,
        slug: `kopi-${tenantId.slice(0, 8)}`,
      })
      .returning()

    const [product] = await db
      .insert(products)
      .values({
        name: 'Kopi Susu',
        basePrice: 20000,
        categoryId: category.id,
        organizationId: tenantId,
      })
      .returning()

    const [variant] = await db
      .insert(productVariants)
      .values({
        name: 'Ukuran',
        productId: product.id,
      })
      .returning()

    await db.insert(variantOptions).values({
      label: 'Large',
      priceModifier: 5000,
      variantId: variant.id,
    })

    await db.insert(analyticsEvents).values({
      event: 'page_view',
      organizationId: tenantId,
      visitorHash: 'visitor-hash-cleanup-test',
    })

    await db.insert(subscriptionPayments).values({
      amount: 299000,
      organizationId: tenantId,
      paymentKind: 'tier_activation',
      snapshotTier: 'starter',
      status: 'pending',
      userId: createdUserId,
    })

    await db.insert(invitation).values({
      id: crypto.randomUUID(),
      email: 'staff@growfin.test',
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterId: createdUserId,
      organizationId: tenantId,
      role: 'member',
    })

    await fixture.cleanup()
    fixture = null

    expect(
      await db.select().from(variantOptions).where(eq(variantOptions.variantId, variant.id)),
    ).toHaveLength(0)
    expect(
      await db.select().from(productVariants).where(eq(productVariants.productId, product.id)),
    ).toHaveLength(0)
    expect(
      await db.select().from(products).where(eq(products.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(
      await db.select().from(categories).where(eq(categories.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(
      await db.select().from(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(
      await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(
      await db
        .select()
        .from(storefrontConfigs)
        .where(eq(storefrontConfigs.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(
      await db.select().from(invitation).where(eq(invitation.organizationId, tenantId)),
    ).toHaveLength(0)
    expect(await db.select().from(member).where(eq(member.organizationId, tenantId))).toHaveLength(
      0,
    )
    expect(await db.select().from(tenants).where(eq(tenants.id, tenantId))).toHaveLength(0)
    expect(
      await db
        .select()
        .from(user)
        .where(inArray(user.id, [createdUserId])),
    ).toHaveLength(1)
  })
})
