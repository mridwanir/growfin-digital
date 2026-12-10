import type { SubscriptionTier } from '@/features/billing/plans'

import { sql } from 'drizzle-orm'
import { bigint, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { SUBSCRIPTION_TIERS } from '@/features/billing/plans'

import { organization, user } from './auth'

export const PAYMENT_KINDS = ['activation', 'upgrade', 'renewal'] as const
export type PaymentKind = (typeof PAYMENT_KINDS)[number]
const toSqlList = (values: readonly string[]) =>
  sql.join(
    values.map(value => sql.raw(`'${value}'`)),
    sql`, `,
  )

export type SubscriptionPaymentStatus = 'pending' | 'paid' | 'failed' | 'expired'

export const subscriptionPayments = pgTable(
  'subscription_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    fromTier: text('from_tier').$type<SubscriptionTier | null>(),
    paidAt: timestamp('paid_at', { mode: 'date', withTimezone: true }),
    paymentGatewayRef: text('payment_gateway_ref'),
    paymentKind: text('payment_kind').$type<PaymentKind>().notNull().default('activation'),
    paymentMethod: text('payment_method'),
    snapshotTier: text('snapshot_tier').$type<SubscriptionTier>().notNull(),
    status: text('status').$type<SubscriptionPaymentStatus>().notNull().default('pending'),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
  },
  table => [
    index('subscription_payments_organization_id_idx').on(table.organizationId),
    index('subscription_payments_user_id_idx').on(table.userId),
    check(
      'subscription_payments_payment_kind_check',
      sql`${table.paymentKind} IN (${toSqlList(PAYMENT_KINDS)})`,
    ),
    // `trial` is never bought, so it is not a valid snapshot tier.
    check(
      'subscription_payments_snapshot_tier_check',
      sql`${table.snapshotTier} IN (${toSqlList(SUBSCRIPTION_TIERS.filter(tier => tier !== 'trial'))})`,
    ),
    check(
      'subscription_payments_from_tier_check',
      sql`${table.fromTier} IS NULL OR ${table.fromTier} IN (${toSqlList(SUBSCRIPTION_TIERS)})`,
    ),
  ],
)

export type SubscriptionPayment = typeof subscriptionPayments.$inferSelect
export type NewSubscriptionPayment = typeof subscriptionPayments.$inferInsert
