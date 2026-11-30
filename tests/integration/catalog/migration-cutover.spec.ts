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

describe('Catalog schema cutover migration (Ticket 108)', () => {
  it('migrates is_active to status, allows multiple null SKUs, and enforces case-insensitive SKU uniqueness per org', async () => {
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
      const targetDir = '20261130193853_adorable_speed_demon'
      const preCutoverDirs = migrationDirs.filter(dir => dir < targetDir)

      for (const dir of preCutoverDirs) {
        const sqlText = fs.readFileSync(path.join(migrationsRoot, dir, 'migration.sql'), 'utf8')
        for (const statement of splitDrizzleStatements(sqlText)) {
          await pglite.exec(statement)
        }
      }

      // Seed legacy organizations and products before the catalog cutover migration
      await pglite.exec(`
        INSERT INTO "organization" ("id", "name", "slug", "status") VALUES
          ('org-a', 'Store A', 'store-a', 'published'),
          ('org-b', 'Store B', 'store-b', 'published');

        INSERT INTO "products" ("id", "name", "base_price", "is_active", "organization_id") VALUES
          ('00000000-0000-4000-8000-000000000001', 'Active Legacy Product', 25000, true, 'org-a'),
          ('00000000-0000-4000-8000-000000000002', 'Inactive Legacy Product', 18000, false, 'org-a');
      `)

      const cutoverSql = fs.readFileSync(
        path.join(migrationsRoot, targetDir, 'migration.sql'),
        'utf8',
      )
      for (const statement of splitDrizzleStatements(cutoverSql)) {
        await pglite.exec(statement)
      }

      const migratedRows = await migrationDb.execute<{
        id: string
        low_stock_threshold: number | null
        sku: string | null
        status: string
      }>(sql`SELECT id, status, sku, low_stock_threshold FROM "products" ORDER BY id`)

      expect(migratedRows.rows).toEqual([
        {
          id: '00000000-0000-4000-8000-000000000001',
          low_stock_threshold: null,
          sku: null,
          status: 'active',
        },
        {
          id: '00000000-0000-4000-8000-000000000002',
          low_stock_threshold: null,
          sku: null,
          status: 'draft',
        },
      ])

      const isActiveCol = await migrationDb.execute<{ column_name: string }>(
        sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'is_active'`,
      )
      expect(isActiveCol.rows).toHaveLength(0)

      // Multiple NULL SKUs allowed within the same organization
      await pglite.exec(`
        INSERT INTO "products" ("id", "name", "base_price", "sku", "organization_id") VALUES
          ('00000000-0000-4000-8000-000000000003', 'Null SKU A', 10000, NULL, 'org-a'),
          ('00000000-0000-4000-8000-000000000004', 'Null SKU B', 12000, NULL, 'org-a');
      `)

      // Case-insensitive SKU uniqueness per organization
      await pglite.exec(`
        INSERT INTO "products" ("id", "name", "base_price", "sku", "organization_id") VALUES
          ('00000000-0000-4000-8000-000000000005', 'SKU Product A', 15000, 'KOPI-001', 'org-a'),
          ('00000000-0000-4000-8000-000000000006', 'SKU Product B', 15000, 'kopi-001', 'org-b');
      `)

      let duplicateErrorCode: string | undefined
      try {
        await pglite.exec(`
          INSERT INTO "products" ("id", "name", "base_price", "sku", "organization_id") VALUES
            ('00000000-0000-4000-8000-000000000007', 'Duplicate SKU A', 15000, 'kopi-001', 'org-a');
        `)
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'code' in err) {
          duplicateErrorCode = String(err.code)
        }
      }

      expect(duplicateErrorCode).toBe('23505')
    } finally {
      await pglite.close()
    }
  })
})
