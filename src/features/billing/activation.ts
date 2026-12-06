import type { SubscriptionTier } from './plans'
import type { ActivateSubscriptionPaymentParams, ActivationResult } from './types'

import { and, eq, ne } from 'drizzle-orm'
import { revalidatePath, revalidateTag } from 'next/cache'

import { db } from '@/db'
import { member } from '@/db/schema/auth'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { tenants } from '@/features/auth/server'

import { sendInvoiceEmail } from './invoice'
import { isSubscriptionTier, PLAN_DEFINITIONS } from './plans'
import { InvalidSubscriptionTierError, PaymentAmountMismatchError } from './types'

import 'server-only'

const MS_PER_DAY = 24 * 60 * 60 * 1000

function computeExtendedDate(
  currentExpiry: Date | null | undefined,
  durationDays: number,
  now: Date,
): Date {
  const baseMs =
    currentExpiry &&
    Number.isFinite(currentExpiry.getTime()) &&
    currentExpiry.getTime() > now.getTime()
      ? currentExpiry.getTime()
      : now.getTime()
  return new Date(baseMs + durationDays * MS_PER_DAY)
}

export { InvalidSubscriptionTierError, PaymentAmountMismatchError }

export async function activateSubscriptionPayment({
  grossAmount,
  paymentGatewayRef,
  paymentId,
  paymentMethod,
}: ActivateSubscriptionPaymentParams): Promise<ActivationResult> {
  const result = await db.transaction(async tx => {
    const [existingPayment] = await tx
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.id, paymentId))

    if (!existingPayment) {
      throw new Error(`Subscription payment ${paymentId} not found`)
    }

    const [existingTenant] = await tx
      .select()
      .from(tenants)
      .where(eq(tenants.id, existingPayment.organizationId))

    if (!existingTenant) {
      throw new Error(`Tenant ${existingPayment.organizationId} not found`)
    }

    // Idempotency: if already paid, return without mutating
    if (existingPayment.status === 'paid') {
      return {
        alreadyPaid: true,
        payment: existingPayment,
        tenant: existingTenant,
      }
    }

    if (
      typeof grossAmount !== 'number' ||
      !Number.isFinite(grossAmount) ||
      Math.round(grossAmount) !== existingPayment.amount
    ) {
      throw new PaymentAmountMismatchError({
        expectedAmount: existingPayment.amount,
        paymentId: existingPayment.id,
        receivedAmount: grossAmount,
      })
    }

    if (!isSubscriptionTier(existingPayment.snapshotTier)) {
      throw new InvalidSubscriptionTierError(existingPayment.snapshotTier)
    }

    const snapshotTier: SubscriptionTier = existingPayment.snapshotTier
    const targetPlan = PLAN_DEFINITIONS[snapshotTier]
    const now = new Date()

    const siteActiveUntil =
      targetPlan.durationDays === null
        ? null
        : computeExtendedDate(existingTenant.siteActiveUntil, targetPlan.durationDays, now)

    const previousTier = existingPayment.fromTier ?? existingTenant.packageTier
    const hadCustomDomain = Boolean(
      previousTier &&
      isSubscriptionTier(previousTier) &&
      PLAN_DEFINITIONS[previousTier].capabilities.customDomain,
    )

    let domainActiveUntil: Date | null = null
    if (targetPlan.includedDomainYears !== null) {
      if (
        existingPayment.paymentKind === 'domain_renewal' ||
        existingTenant.domainActiveUntil === null ||
        !hadCustomDomain
      ) {
        domainActiveUntil = computeExtendedDate(
          existingTenant.domainActiveUntil,
          365 * targetPlan.includedDomainYears,
          now,
        )
      } else {
        domainActiveUntil = new Date(existingTenant.domainActiveUntil)
      }
    }

    const [updatedPayment] = await tx
      .update(subscriptionPayments)
      .set({
        paidAt: now,
        paymentGatewayRef: paymentGatewayRef ?? existingPayment.paymentGatewayRef,
        paymentMethod: paymentMethod ?? existingPayment.paymentMethod,
        status: 'paid',
        updatedAt: now,
      })
      .where(eq(subscriptionPayments.id, paymentId))
      .returning()

    if (existingPayment.userId) {
      const [existingMember] = await tx
        .select()
        .from(member)
        .where(
          and(
            eq(member.organizationId, existingTenant.id),
            eq(member.userId, existingPayment.userId),
          ),
        )
        .limit(1)

      if (!existingMember) {
        await tx.insert(member).values({
          id: crypto.randomUUID(),
          organizationId: existingTenant.id,
          role: 'owner',
          userId: existingPayment.userId,
        })
      }
    }

    const [updatedTenant] = await tx
      .update(tenants)
      .set({
        domainActiveUntil,
        packageTier: snapshotTier,
        siteActiveUntil,
        status: 'published',
        updatedAt: now,
      })
      .where(eq(tenants.id, existingTenant.id))
      .returning()

    return {
      alreadyPaid: false,
      payment: updatedPayment,
      tenant: updatedTenant,
    }
  })

  if (!result.alreadyPaid) {
    try {
      revalidatePath('/dashboard')
      revalidatePath('/dashboard/settings')
      revalidatePath('/dashboard/products')
      revalidatePath('/dashboard/editor')
      revalidatePath(`/site/${result.tenant.slug}`)
      revalidatePath(`/preview/${result.tenant.slug}`)
      revalidateTag(`storefront-${result.tenant.slug}`, { expire: 0 })
      if (result.tenant.customDomain) {
        revalidatePath(`/site/${result.tenant.customDomain}`)
        revalidateTag(`storefront-${result.tenant.customDomain}`, { expire: 0 })
      }
    } catch {
      // Revalidation errors are non-critical outside server request context
    }

    try {
      await sendInvoiceEmail({
        amount: result.payment.amount,
        businessName: result.tenant.name,
        locale: result.tenant.defaultLocale,
        orderId: result.payment.id,
        packageTier: result.payment.snapshotTier,
        paidAt: result.payment.paidAt ?? new Date(),
        paymentMethod: result.payment.paymentMethod,
        slug: result.tenant.slug,
        userId: result.payment.userId,
      })
    } catch (err) {
      console.error('[Invoice Email] Failed to send invoice email:', err)
    }
  }

  return result
}

export async function markSubscriptionPaymentFailedOrExpired({
  paymentId,
  status,
}: {
  paymentId: string
  status: 'failed' | 'expired'
}) {
  const [updatedPayment] = await db
    .update(subscriptionPayments)
    .set({
      status,
      updatedAt: new Date(),
    })
    .where(and(eq(subscriptionPayments.id, paymentId), ne(subscriptionPayments.status, 'paid')))
    .returning()

  return updatedPayment
}
