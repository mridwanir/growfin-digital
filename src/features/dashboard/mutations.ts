import type { UpdateTenantSettingsInput } from './types'
import type { OperatingHours } from '@/db/schema/auth'

import { eq } from 'drizzle-orm'

import { db } from '@/db'
import { tenants } from '@/features/auth/server'

import { getTenantSettings } from './queries'

import 'server-only'

/**
 * Executes a targeted row-level update on basic business details without clobbering catalog data or
 * unrelated visual content.
 */
export async function updateTenantSettings(
  tenantId: string,
  userId: string,
  input: UpdateTenantSettingsInput,
) {
  const current = await getTenantSettings(tenantId, userId)
  if (!current) return null

  const updatedOperatingHours: OperatingHours = input.operatingHours
    ? {
        ...(current.operatingHours || {}),
        ...input.operatingHours,
      }
    : current.operatingHours || {}

  const [updated] = await db
    .update(tenants)
    .set({
      name: input.name !== undefined ? input.name : current.name,
      address: input.address !== undefined ? input.address : current.address,
      businessType: input.businessType !== undefined ? input.businessType : current.businessType,
      category: input.category !== undefined ? input.category : current.category,
      city: input.city !== undefined ? input.city : current.city,
      operatingHours: updatedOperatingHours,
      phone: input.phone !== undefined ? input.phone : current.phone,
      timeZone: input.timeZone !== undefined ? input.timeZone : current.timeZone,
      updatedAt: new Date(),
      defaultLocale:
        input.defaultLocale !== undefined ? input.defaultLocale : current.defaultLocale,
      transactionIntent:
        input.transactionIntent !== undefined ? input.transactionIntent : current.transactionIntent,
    })
    .where(eq(tenants.id, tenantId))
    .returning()
  return updated ?? null
}
