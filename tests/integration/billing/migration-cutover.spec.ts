import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function splitDrizzleStatements(migrationSql: string): string[] {
  return migrationSql
    .split('--> statement-breakpoint')
    .map(statement => statement.trim())
    .filter(Boolean)
}

describe('Database schema cutover migration (Ticket 101)', () => {
  it('renames orders to subscription_payments and remaps legacy tier rows via PGlite', async () => {
    const pglite = new PGlite()
    const migrationDb = drizzle({ client: pglite })

    try {
      await pglite.exec(`
        CREATE SCHEMA IF NOT EXISTS "neon_auth";
        CREATE TABLE IF NOT EXISTS "neon_auth"."user" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "name" text NOT NULL,
          "email" text NOT NULL UNIQUE,
          "emailVerified" boolean NOT NULL DEFAULT false,
          "image" text,
          "role" text,
          "banned" boolean DEFAULT false,
          "banReason" text,
          "banExpires" timestamp with time zone,
          "createdAt" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS "neon_auth"."organization" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "name" text NOT NULL,
          "slug" text NOT NULL UNIQUE,
          "logo" text,
          "createdAt" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "metadata" text
        );
      `)

      const migrationsRoot = path.join(process.cwd(), 'migrations')
      const migrationDirs = fs.readdirSync(migrationsRoot).sort()
      const targetDir = '20261130112642_lively_zzzax'
      const preCutoverDirs = migrationDirs.filter(dir => dir < targetDir)

      for (const dir of preCutoverDirs) {
        const sqlText = fs.readFileSync(path.join(migrationsRoot, dir, 'migration.sql'), 'utf8')
        for (const statement of splitDrizzleStatements(sqlText)) {
          await pglite.exec(statement)
        }
      }

      // Seed legacy organizations and orders before the cutover migration
      await pglite.exec(`
        INSERT INTO "organization" ("id", "name", "slug", "package_tier", "status") VALUES
          ('org-free', 'Free Store', 'free-store', 'free', 'published'),
          ('org-trial', 'Trial Store', 'trial-store', 'free_trial', 'published'),
          ('org-instant', 'Instant Store', 'instant-store', 'instant', 'published'),
          ('org-instan', 'Instan Store', 'instan-store', 'instan', 'published'),
          ('org-pro', 'Pro Store', 'pro-store', 'pro', 'published'),
          ('org-pro-basic', 'Pro Basic Store', 'pro-basic-store', 'pro-basic', 'published'),
          ('org-pro-adv', 'Pro Adv Store', 'pro-adv-store', 'pro-advanced', 'published');

        INSERT INTO "orders" ("id", "organization_id", "amount", "snapshot_tier", "status") VALUES
          ('00000000-0000-4000-8000-000000000001', 'org-free', 299000, NULL, 'paid'),
          ('00000000-0000-4000-8000-000000000002', 'org-trial', 299000, 'free_trial', 'paid'),
          ('00000000-0000-4000-8000-000000000003', 'org-instant', 299000, 'instan', 'paid'),
          ('00000000-0000-4000-8000-000000000004', 'org-pro', 999000, 'pro', 'paid'),
          ('00000000-0000-4000-8000-000000000005', 'org-pro-adv', 2490000, 'pro-advanced', 'paid');
      `)

      const cutoverSql = fs.readFileSync(
        path.join(migrationsRoot, targetDir, 'migration.sql'),
        'utf8',
      )
      for (const statement of splitDrizzleStatements(cutoverSql)) {
        await pglite.exec(statement)
      }

      const orgRows = await migrationDb.execute<{
        id: string
        package_tier: string | null
        status: string
        transaction_intent: string
      }>(sql`SELECT id, package_tier, status, transaction_intent FROM "organization" ORDER BY id`)

      const orgById = new Map(orgRows.rows.map(row => [row.id, row]))
      expect(orgById.get('org-free')).toMatchObject({
        package_tier: null,
        status: 'draft',
        transaction_intent: 'direct_order',
      })
      expect(orgById.get('org-trial')).toMatchObject({
        package_tier: null,
        status: 'draft',
      })
      expect(orgById.get('org-instant')).toMatchObject({
        package_tier: 'starter',
        status: 'published',
      })
      expect(orgById.get('org-instan')).toMatchObject({
        package_tier: 'starter',
        status: 'published',
      })
      expect(orgById.get('org-pro')).toMatchObject({
        package_tier: 'growth',
        status: 'published',
      })
      expect(orgById.get('org-pro-basic')).toMatchObject({
        package_tier: 'growth',
        status: 'published',
      })
      expect(orgById.get('org-pro-adv')).toMatchObject({
        package_tier: 'scale',
        status: 'published',
      })

      const paymentRows = await migrationDb.execute<{
        id: string
        from_tier: string | null
        payment_kind: string
        snapshot_tier: string
      }>(
        sql`SELECT id, payment_kind, snapshot_tier, from_tier FROM "subscription_payments" ORDER BY id`,
      )

      expect(paymentRows.rows).toEqual([
        {
          id: '00000000-0000-4000-8000-000000000001',
          from_tier: null,
          payment_kind: 'tier_activation',
          snapshot_tier: 'starter',
        },
        {
          id: '00000000-0000-4000-8000-000000000002',
          from_tier: null,
          payment_kind: 'tier_activation',
          snapshot_tier: 'starter',
        },
        {
          id: '00000000-0000-4000-8000-000000000003',
          from_tier: null,
          payment_kind: 'tier_activation',
          snapshot_tier: 'starter',
        },
        {
          id: '00000000-0000-4000-8000-000000000004',
          from_tier: null,
          payment_kind: 'tier_activation',
          snapshot_tier: 'growth',
        },
        {
          id: '00000000-0000-4000-8000-000000000005',
          from_tier: null,
          payment_kind: 'tier_activation',
          snapshot_tier: 'scale',
        },
      ])
    } finally {
      await pglite.close()
    }
  })
})
