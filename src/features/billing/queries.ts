import type { SubscriptionPayment } from '@/db/schema/subscription-payments'

import { desc, eq } from 'drizzle-orm'

import { db } from '@/db'
import { subscriptionPayments } from '@/db/schema/subscription-payments'

import 'server-only'

/**
 * Returns all subscription payment records for a tenant, ordered newest first.
 */
export async function getTenantSubscriptionPayments(
  tenantId: string,
): Promise<SubscriptionPayment[]> {
  return db
    .select()
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.organizationId, tenantId))
    .orderBy(desc(subscriptionPayments.createdAt))
}
