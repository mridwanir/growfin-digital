import type { SubscriptionTier } from '@/features/billing/plans'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'
import type { GooglePlaceTypesPayload } from '@/lib/schemas/auth-place-types'
import type { DailySchedule, OperatingHours } from '@/lib/schemas/operating-hours'
import type { BusinessType, TransactionIntent } from '@/lib/schemas/tenant'

import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'

import { SUBSCRIPTION_TIERS } from '@/features/billing/plans'
import { INDONESIAN_TIME_ZONES } from '@/lib/i18n/timezone'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/lib/schemas/tenant'

export type StoreStatus = 'draft' | 'published' | 'suspended' | 'locked'
export type {
  BusinessType,
  DailySchedule,
  GooglePlaceTypesPayload,
  IndonesianTimeZone,
  OperatingHours,
  SubscriptionTier,
  TransactionIntent,
}
export { BUSINESS_TYPES, TRANSACTION_INTENTS }

const INDONESIAN_TIME_ZONE_SQL = sql.join(
  INDONESIAN_TIME_ZONES.map(zone => sql.raw(`'${zone}'`)),
  sql`, `,
)
const SUBSCRIPTION_TIER_SQL = sql.join(
  SUBSCRIPTION_TIERS.map(tier => sql.raw(`'${tier}'`)),
  sql`, `,
)
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    activeOrganizationId: text('active_organization_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    ipAddress: text('ip_address'),
    token: text('token').notNull().unique(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  table => [
    index('session_user_id_idx').on(table.userId),
    index('session_active_organization_id_idx').on(table.activeOrganizationId),
  ],
)

export const organization = pgTable(
  'organization',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    address: text('address'),
    businessType: text('business_type').$type<BusinessType | null>(),
    category: text('category'),
    city: varchar('city', { length: 100 }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).defaultNow().notNull(),
    customDomain: varchar('custom_domain', { length: 255 }).unique(),
    defaultLocale: text('default_locale').$type<AppLocale>().default('id').notNull(),
    domainActiveUntil: timestamp('domain_active_until', { mode: 'date', withTimezone: true }),
    googleMapsUrl: text('google_maps_url'),
    googlePlaceId: text('google_place_id'),
    googlePlaceTypes: jsonb('google_place_types').$type<GooglePlaceTypesPayload | null>(),
    logo: text('logo'),
    metadata: text('metadata'),
    operatingHours: jsonb('operating_hours').$type<OperatingHours>().default({}),
    packageTier: text('package_tier').$type<SubscriptionTier | null>().default('trial'),
    phone: varchar('phone', { length: 32 }),
    siteActiveUntil: timestamp('site_active_until', { mode: 'date', withTimezone: true }),
    slug: text('slug').notNull().unique(),
    status: text('status').$type<StoreStatus>().default('draft').notNull(),
    timeZone: text('time_zone').$type<IndonesianTimeZone>().default('Asia/Jakarta').notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).defaultNow().notNull(),
    transactionIntent: text('transaction_intent')
      .$type<TransactionIntent>()
      .default('direct_order')
      .notNull(),
  },
  table => [
    check('organization_time_zone_check', sql`${table.timeZone} IN (${INDONESIAN_TIME_ZONE_SQL})`),
    check(
      'organization_package_tier_check',
      sql`${table.packageTier} IS NULL OR ${table.packageTier} IN (${SUBSCRIPTION_TIER_SQL})`,
    ),
  ],
)
export type Tenant = typeof organization.$inferSelect
export type NewTenant = typeof organization.$inferInsert
export type TenantStatus = StoreStatus

export const member = pgTable(
  'member',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).defaultNow().notNull(),
    role: text('role').notNull().default('member'),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  table => [
    index('member_organization_id_idx').on(table.organizationId),
    index('member_user_id_idx').on(table.userId),
    uniqueIndex('member_organization_id_user_id_idx').on(table.organizationId, table.userId),
  ],
)

export const invitation = pgTable(
  'invitation',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).defaultNow().notNull(),
    email: text('email').notNull(),
    expiresAt: timestamp('expires_at', { mode: 'date', withTimezone: true }).notNull(),
    role: text('role'),
    status: text('status').notNull().default('pending'),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
  },
  table => [
    index('invitation_organization_id_idx').on(table.organizationId),
    index('invitation_email_idx').on(table.email),
    index('invitation_inviter_id_idx').on(table.inviterId),
  ],
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accessToken: text('access_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    accountId: text('account_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    idToken: text('id_token'),
    password: text('password'),
    providerId: text('provider_id').notNull(),
    refreshToken: text('refresh_token'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  table => [index('account_user_id_idx').on(table.userId)],
)

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  identifier: text('identifier').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  value: text('value').notNull(),
})

export type User = typeof user.$inferSelect
export type Session = typeof session.$inferSelect
export type Account = typeof account.$inferSelect
export type Verification = typeof verification.$inferSelect
export type Organization = typeof organization.$inferSelect
export type NewOrganization = typeof organization.$inferInsert
export type Member = typeof member.$inferSelect
export type NewMember = typeof member.$inferInsert
export type Invitation = typeof invitation.$inferSelect
export type NewInvitation = typeof invitation.$inferInsert
