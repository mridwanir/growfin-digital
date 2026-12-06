import type { DashboardOverviewData } from './types'
import type { AnalyticsRange } from '@/features/analytics'

import { and, eq } from 'drizzle-orm'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
import { createEmptyAnalyticsMetrics, resolveAnalyticsRange } from '@/features/analytics'
import { getTenantAnalyticsMetrics } from '@/features/analytics/server'
import { getMerchantTenants, requireActiveTenantContext, tenants } from '@/features/auth/server'

import 'server-only'

export { getMerchantTenants }

/**
 * Returns a tenant matching both slug and userId, or null if not found.
 */
export async function getTenantBySlug(slug: string, userId: string) {
  if (!slug || !userId) {
    return null
  }

  const [tenant] = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      address: tenants.address,
      businessType: tenants.businessType,
      category: tenants.category,
      city: tenants.city,
      createdAt: tenants.createdAt,
      customDomain: tenants.customDomain,
      defaultLocale: tenants.defaultLocale,
      domainActiveUntil: tenants.domainActiveUntil,
      googleMapsUrl: tenants.googleMapsUrl,
      logo: tenants.logo,
      metadata: tenants.metadata,
      operatingHours: tenants.operatingHours,
      packageTier: tenants.packageTier,
      phone: tenants.phone,
      siteActiveUntil: tenants.siteActiveUntil,
      slug: tenants.slug,
      status: tenants.status,
      timeZone: tenants.timeZone,
      transactionIntent: tenants.transactionIntent,
      updatedAt: tenants.updatedAt,
      userId: member.userId,
    })
    .from(tenants)
    .innerJoin(member, eq(member.organizationId, tenants.id))
    .where(and(eq(tenants.slug, slug), eq(member.userId, userId)))
    .limit(1)

  return tenant ?? null
}

/**
 * Returns settings and branding content for a specific tenant owned by the user.
 */
export async function getTenantSettings(tenantId: string, userId: string) {
  const [tenant] = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      address: tenants.address,
      businessType: tenants.businessType,
      category: tenants.category,
      city: tenants.city,
      customDomain: tenants.customDomain,
      defaultLocale: tenants.defaultLocale,
      domainActiveUntil: tenants.domainActiveUntil,
      googleMapsUrl: tenants.googleMapsUrl,
      operatingHours: tenants.operatingHours,
      packageTier: tenants.packageTier,
      phone: tenants.phone,
      siteActiveUntil: tenants.siteActiveUntil,
      slug: tenants.slug,
      status: tenants.status,
      timeZone: tenants.timeZone,
      transactionIntent: tenants.transactionIntent,
      updatedAt: tenants.updatedAt,
      userId: member.userId,
    })
    .from(tenants)
    .innerJoin(member, eq(member.organizationId, tenants.id))
    .where(and(eq(tenants.id, tenantId), eq(member.userId, userId)))
    .limit(1)

  return tenant ?? null
}

/**
 * Retrieves serialized dashboard overview data including active tenant DTO, merchant user name, and
 * behavioral analytics metrics for the resolved date range.
 */
export async function getDashboardOverviewData(
  range: AnalyticsRange = '30d',
): Promise<DashboardOverviewData> {
  const resolvedRange = resolveAnalyticsRange(range)
  const context = await requireActiveTenantContext()
  const { currentTenant, session } = context
  const metrics = await getTenantAnalyticsMetrics(currentTenant.id, session.user.id, resolvedRange)

  return {
    metrics: metrics ?? createEmptyAnalyticsMetrics(resolvedRange, currentTenant.timeZone),
    range: resolvedRange,
    userName: session.user.name ?? '',
    tenant: {
      id: currentTenant.id,
      name: currentTenant.name,
      address: currentTenant.address,
      businessType: currentTenant.businessType,
      category: currentTenant.category,
      city: currentTenant.city,
      customDomain: currentTenant.customDomain,
      domainActiveUntil: currentTenant.domainActiveUntil,
      packageTier: currentTenant.packageTier,
      phone: currentTenant.phone,
      siteActiveUntil: currentTenant.siteActiveUntil,
      slug: currentTenant.slug,
      status: currentTenant.status,
      timeZone: currentTenant.timeZone,
      transactionIntent: currentTenant.transactionIntent,
    },
  }
}
