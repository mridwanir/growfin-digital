import { and, eq } from 'drizzle-orm'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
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
 * Retrieves dashboard overview data including active tenant context and analytics metrics.
 */
export async function getDashboardOverviewData() {
  const context = await requireActiveTenantContext()
  const metrics = await getTenantAnalyticsMetrics(
    context.currentTenant.id,
    context.session.user.id,
    '30d',
  )

  return {
    ...context,
    metrics: metrics
      ? {
          checkoutCompletes: metrics.kpis.whatsappDispatches,
          checkoutStarts: metrics.kpis.checkoutStarts,
          conversionRate: metrics.kpis.conversionRate,
          pageViews: metrics.kpis.storefrontViews,
          uniqueVisitors: metrics.kpis.uniqueDailyVisits,
          topSources: metrics.trafficSources.items.slice(0, 5).map(item => ({
            count: item.visits,
            source: item.label,
          })),
        }
      : {
          checkoutCompletes: 0,
          checkoutStarts: 0,
          conversionRate: 0,
          pageViews: 0,
          topSources: [],
          uniqueVisitors: 0,
        },
  }
}
