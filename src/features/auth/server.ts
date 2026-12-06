import type {
  ActiveTenantContext,
  MerchantTenantSummary,
  NewTenant,
  Tenant,
  TenantContextResult,
  TenantStatus,
} from './types'
import type { AuthSession, AuthUser, SessionResult } from '@/lib/auth/server'

import { desc, eq } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { cache } from 'react'

import { db } from '@/db'
import { member, organization } from '@/db/schema/auth'
import { auth, getSession, getSessionCookieDomain, requireAuth } from '@/lib/auth/server'

import 'server-only'

export type {
  ActiveTenantContext,
  AuthSession,
  AuthUser,
  MerchantTenantSummary,
  NewTenant,
  SessionResult,
  Tenant,
  TenantContextResult,
  TenantStatus,
}
export { organization as tenants } from '@/db/schema/auth'
export { auth, getSession, getSessionCookieDomain, requireAuth }

/**
 * Returns all tenants owned by the given merchant user.
 */
export const getMerchantTenants = cache(
  async (userId: string): Promise<MerchantTenantSummary[]> => {
    return db
      .select({
        id: organization.id,
        name: organization.name,
        address: organization.address,
        category: organization.category,
        city: organization.city,
        createdAt: organization.createdAt,
        customDomain: organization.customDomain,
        packageTier: organization.packageTier,
        phone: organization.phone,
        siteActiveUntil: organization.siteActiveUntil,
        slug: organization.slug,
        status: organization.status,
        updatedAt: organization.updatedAt,
      })
      .from(organization)
      .innerJoin(member, eq(member.organizationId, organization.id))
      .where(eq(member.userId, userId))
      .orderBy(desc(organization.createdAt))
  },
)

/**
 * Resolves the active Tenant for the current merchant session without side effects. Fails closed
 * whenever `session.activeOrganizationId` is missing or not owned by the user.
 */
export const resolveActiveTenantContext = cache(async (): Promise<TenantContextResult> => {
  const { data: sessionData } = await getSession()
  if (!sessionData?.user?.id) {
    return { status: 'unauthenticated' }
  }

  const activeTenantId = sessionData.session?.activeOrganizationId
  if (!activeTenantId) {
    return { status: 'no_tenant' }
  }

  const tenants = await getMerchantTenants(sessionData.user.id)
  const currentTenantSummary = tenants.find(tenant => tenant.id === activeTenantId)
  if (!currentTenantSummary) {
    return { status: 'no_tenant' }
  }

  const [fullTenant] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, currentTenantSummary.id))
    .limit(1)

  if (!fullTenant) {
    return { status: 'no_tenant' }
  }

  return {
    currentTenant: fullTenant,
    session: sessionData,
    status: 'authenticated',
    tenants,
  }
})

/**
 * Enforces authenticated merchant session with an active Tenant. Redirects to `/login` if
 * unauthenticated, and `/onboarding` if no tenant exists.
 */
export async function requireActiveTenantContext(): Promise<ActiveTenantContext> {
  const result = await resolveActiveTenantContext()
  if (result.status === 'unauthenticated') {
    redirect('/login')
  }
  if (result.status === 'no_tenant') {
    redirect('/onboarding')
  }
  return result
}

/**
 * Enforces authenticated merchant session with an active Tenant for API route handlers.
 */
export async function requireActiveTenantApiContext(): Promise<
  | { response: NextResponse }
  | { tenantContext: Extract<TenantContextResult, { status: 'authenticated' }> }
> {
  const tenantContext = await resolveActiveTenantContext()
  if (tenantContext.status === 'unauthenticated') {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  if (tenantContext.status === 'no_tenant') {
    return {
      response: NextResponse.json({ error: 'Tenant not found or forbidden' }, { status: 403 }),
    }
  }
  return { tenantContext }
}

/**
 * Returns true if a Tenant with the given normalized slug already exists.
 */
export async function isTenantSlugTaken(slug: string): Promise<boolean> {
  const [existing] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, slug))
    .limit(1)
  return Boolean(existing)
}
