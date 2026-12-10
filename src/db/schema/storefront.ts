import type {
  FooterSocialLinks,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontConfigStatus,
  StorefrontRegion,
  StorefrontTheme,
} from '@/lib/schemas/storefront'

import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { organization } from './auth'

export type {
  FooterSocialLinks,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontConfigStatus,
  StorefrontRegion,
  StorefrontTheme,
}

// ---------------------------------------------------------------------------
// Storefront Configs Table
// ---------------------------------------------------------------------------
export const storefrontConfigs = pgTable(
  'storefront_configs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    blocks: jsonb('sections').$type<StorefrontBlock[]>().notNull().default([]),
    status: text('status').$type<StorefrontConfigStatus>().notNull().default('draft'),
    theme: jsonb('theme').$type<StorefrontTheme>().notNull().default({}),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
  },
  table => [
    index('storefront_configs_organization_id_idx').on(table.organizationId),
    uniqueIndex('storefront_configs_organization_id_status_idx').on(
      table.organizationId,
      table.status,
    ),
  ],
)

export type StorefrontConfig = typeof storefrontConfigs.$inferSelect
export type NewStorefrontConfig = typeof storefrontConfigs.$inferInsert
