import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * A4 and the rollback of the v1.1.0 archive migration (design section 5.3) on an isolated PGlite
 * database: columns for archive, and RESTRICT foreign keys from organization.
 */

const MIGRATIONS_DIR = path.join(process.cwd(), 'migrations')
const ARCHIVE_MIGRATION = '20261210032341_v110_arsip_katalog_fk'

function readMigration(name: string): string[] {
  return fs
    .readFileSync(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8')
    .split('--> statement-breakpoint')
    .map(statement => statement.trim())
    .filter(Boolean)
}

const FK_TABLES = [
  'subscription_payments',
  'categories',
  'products',
  'storefront_configs',
  'analytics_events',
] as const

const ROLLBACK = [
  ...FK_TABLES.flatMap(table => [
    `ALTER TABLE "${table}" DROP CONSTRAINT "${table}_organization_id_organization_id_fkey"`,
    `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE`,
  ]),
  `DELETE FROM "product_variants" WHERE "archived_at" IS NOT NULL`,
  `ALTER TABLE "product_variants" DROP COLUMN "archived_at"`,
  `ALTER TABLE "categories" DROP COLUMN "archived_at"`,
]

describe('archive migration and rollback (isolated PGlite)', () => {
  let pg: PGlite

  async function runAll(statements: string[]) {
    for (const statement of statements) {
      await pg.exec(statement)
    }
  }

  async function deleteRules() {
    const result = await pg.query<{ delete_rule: string; table_name: string }>(`
      SELECT tc.table_name, rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.constraint_name LIKE '%_organization_id_organization_id_fkey'
        AND tc.table_name IN ('${FK_TABLES.join("','")}')
      ORDER BY tc.table_name`)
    return Object.fromEntries(result.rows.map(row => [row.table_name, row.delete_rule]))
  }

  beforeAll(async () => {
    pg = new PGlite()
    const all = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter(name => /^\d{14}_/.test(name) && name <= ARCHIVE_MIGRATION)
      .sort()
    if (all.at(-1) !== ARCHIVE_MIGRATION) throw new Error('archive migration must be the latest')
    for (const name of all.slice(0, -1)) {
      await runAll(readMigration(name))
    }
    await pg.exec(`
      INSERT INTO organization (id, name, slug, created_at, package_tier) VALUES ('o-1', 'A', 'a', now(), 'trial');
      INSERT INTO categories (id, name, slug, organization_id) VALUES ('00000000-0000-4000-8000-0000000000c1', 'C', 'c', 'o-1');
      INSERT INTO products (id, name, base_price, organization_id) VALUES ('00000000-0000-4000-8000-0000000000a1', 'P', 1000, 'o-1');
      INSERT INTO product_variants (id, name, product_id) VALUES ('00000000-0000-4000-8000-0000000000b1', 'V', '00000000-0000-4000-8000-0000000000a1');
    `)
  })

  afterAll(async () => {
    await pg.close()
  })

  it('starts with CASCADE foreign keys, then RESTRICT after the migration, and old rows stay unarchived', async () => {
    expect(Object.values(await deleteRules())).toEqual(Array.from({ length: 5 }).fill('CASCADE'))

    await runAll(readMigration(ARCHIVE_MIGRATION))

    expect(Object.values(await deleteRules())).toEqual(Array.from({ length: 5 }).fill('RESTRICT'))
    const legacy = await pg.query<{ archived_at: Date | null }>(
      `SELECT archived_at FROM categories UNION ALL SELECT archived_at FROM product_variants`,
    )
    expect(legacy.rows.map(row => row.archived_at)).toEqual([null, null])
  })

  it('blocks deleting an organization that still owns catalog rows', async () => {
    await expect(pg.exec(`DELETE FROM organization WHERE id = 'o-1'`)).rejects.toMatchObject({
      code: '23001',
    })
    const rows = await pg.query<{ value: number }>(`SELECT count(*)::int AS value FROM products`)
    expect(rows.rows[0]?.value).toBe(1)
  })

  it('rolls back to the previous schema, dropping archived variants only', async () => {
    await pg.exec(`
      UPDATE product_variants SET archived_at = now() WHERE id = '00000000-0000-4000-8000-0000000000b1';
      INSERT INTO product_variants (id, name, product_id) VALUES ('00000000-0000-4000-8000-0000000000b2', 'V2', '00000000-0000-4000-8000-0000000000a1');
    `)

    await runAll(ROLLBACK)

    expect(Object.values(await deleteRules())).toEqual(Array.from({ length: 5 }).fill('CASCADE'))
    const variants = await pg.query<{ name: string }>(`SELECT name FROM product_variants`)
    expect(variants.rows.map(row => row.name)).toEqual(['V2'])
    const columns = await pg.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE column_name = 'archived_at'`,
    )
    expect(columns.rows).toEqual([])

    await pg.exec(`DELETE FROM organization WHERE id = 'o-1'`)
    const left = await pg.query<{ value: number }>(`SELECT count(*)::int AS value FROM products`)
    expect(left.rows[0]?.value).toBe(0)
  })
})
