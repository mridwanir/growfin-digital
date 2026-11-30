import { bigserial, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

import { organization } from './auth'

// ---------------------------------------------------------------------------
// Analytics Event JSONB Types
// ---------------------------------------------------------------------------
export interface Acquisition {
  campaign?: string
  medium?: string
  referrer?: string
  source?: string
}

export interface ProductClickEventData {
  categoryId: string | null
  productId: string
}

export interface CartAddEventData {
  categoryId: string | null
  productId: string
  quantity: number
}

export interface CheckoutCompleteEventData {
  fulfillmentMode?: 'DINE_IN' | 'TAKEAWAY' | 'PICKUP' | 'DELIVERY'
  itemCount: number
  items: Array<{ productId: string; quantity: number }>
  transactionIntent: 'direct_order' | 'appointment_booking' | 'inquiry_quote' | 'reservation'
}

export type AnalyticsEventData =
  | ProductClickEventData
  | CartAddEventData
  | CheckoutCompleteEventData

// ---------------------------------------------------------------------------
// Analytics Events Table
// ---------------------------------------------------------------------------
export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    acquisition: jsonb('acquisition').$type<Acquisition | null>(),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    event: text('event').notNull(),
    eventData: jsonb('event_data').$type<AnalyticsEventData | null>(),
    visitorHash: text('visitor_hash').notNull(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
  },
  table => [
    index('analytics_events_organization_id_created_at_idx').on(
      table.organizationId,
      table.createdAt,
    ),
    index('analytics_events_organization_id_event_created_at_idx').on(
      table.organizationId,
      table.event,
      table.createdAt,
    ),
  ],
)

export type AnalyticsEvent = typeof analyticsEvents.$inferSelect
export type NewAnalyticsEvent = typeof analyticsEvents.$inferInsert
