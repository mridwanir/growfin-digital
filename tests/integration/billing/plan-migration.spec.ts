import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * P14: the v1.1.0 plan migrations on an isolated PGlite database seeded with legacy rows, plus the
 * rollback SQL that is documented in docs/rilis/v1.1.0-design.md section 5.3. This does not touch
 * the shared test database that the other integration specs use.
 */

const MIGRATIONS_DIR = path.join(process.cwd(), 'migrations')
const DATA_MIGRATION = '20261210022552_v110_paket_data'
const CONSTRAINTS_MIGRATION = '20261210022601_v110_paket_constraints'

function readMigration(name: string): string[] {
  return fs
    .readFileSync(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8')
    .split('--> statement-breakpoint')
    .map(statement => statement.trim())
    .filter(Boolean)
}

const ROLLBACK_CONSTRAINTS = [
  `ALTER TABLE "subscription_payments" DROP CONSTRAINT "subscription_payments_from_tier_check"`,
  `ALTER TABLE "subscription_payments" DROP CONSTRAINT "subscription_payments_snapshot_tier_check"`,
  `ALTER TABLE "subscription_payments" DROP CONSTRAINT "subscription_payments_payment_kind_check"`,
  `ALTER TABLE "subscription_payments" ALTER COLUMN "payment_kind" SET DEFAULT 'tier_activation'`,
  `ALTER TABLE "organization" DROP CONSTRAINT "organization_package_tier_check"`,
  `ALTER TABLE "organization" ALTER COLUMN "package_tier" DROP DEFAULT`,
]

const ROLLBACK_DATA = [
  `UPDATE "subscription_payments" SET "payment_kind" = CASE "payment_kind"
    WHEN 'activation' THEN 'tier_activation' WHEN 'upgrade' THEN 'tier_upgrade'
    WHEN 'renewal' THEN 'domain_renewal' ELSE "payment_kind" END`,
  `UPDATE "subscription_payments" SET "from_tier" = CASE "from_tier"
    WHEN 'instan' THEN 'starter' WHEN 'pro_basic' THEN 'growth' WHEN 'pro_advanced' THEN 'scale'
    WHEN 'trial' THEN NULL ELSE "from_tier" END WHERE "from_tier" IS NOT NULL`,
  `UPDATE "subscription_payments" SET "snapshot_tier" = CASE "snapshot_tier"
    WHEN 'instan' THEN 'starter' WHEN 'pro_basic' THEN 'growth' WHEN 'pro_advanced' THEN 'scale'
    ELSE "snapshot_tier" END`,
  `UPDATE "organization" SET "site_active_until" = NULL WHERE "package_tier" = 'pro_advanced'`,
  `UPDATE "organization" SET "package_tier" = CASE "package_tier"
    WHEN 'instan' THEN 'starter' WHEN 'pro_basic' THEN 'growth' WHEN 'pro_advanced' THEN 'scale'
    WHEN 'trial' THEN NULL ELSE "package_tier" END`,
]

describe('P14: v1.1.0 plan migrations and rollback (isolated PGlite)', () => {
  let pg: PGlite

  async function runAll(statements: string[]) {
    for (const statement of statements) {
      await pg.exec(statement)
    }
  }

  async function tiers() {
    const result = await pg.query<{ id: string; package_tier: string | null }>(
      `SELECT id, package_tier FROM organization ORDER BY id`,
    )
    return Object.fromEntries(result.rows.map(row => [row.id, row.package_tier]))
  }

  beforeAll(async () => {
    pg = new PGlite()
    // Apply every migration older than the v1.1.0 ones, exactly as production history has it.
    const earlier = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter(name => /^\d{14}_/.test(name) && name < DATA_MIGRATION)
      .sort()
    for (const name of earlier) {
      await runAll(readMigration(name))
    }

    await pg.exec(`
      INSERT INTO organization (id, name, slug, created_at, package_tier, site_active_until) VALUES
        ('o-starter', 'A', 'a', now(), 'starter', NULL),
        ('o-growth', 'B', 'b', now(), 'growth', NULL),
        ('o-scale', 'C', 'c', now(), 'scale', NULL),
        ('o-scale-timed', 'D', 'd', now(), 'scale', now() + interval '10 days'),
        ('o-null', 'E', 'e', now(), NULL, NULL),
        ('o-enterprise', 'F', 'f', now(), 'enterprise', NULL),
        ('o-junk', 'G', 'g', now(), 'mystery', NULL);
      INSERT INTO subscription_payments (id, organization_id, amount, snapshot_tier, from_tier, payment_kind, status) VALUES
        ('00000000-0000-4000-8000-000000000001', 'o-starter', 299000, 'starter', NULL, 'tier_activation', 'paid'),
        ('00000000-0000-4000-8000-000000000002', 'o-growth', 700000, 'growth', 'starter', 'tier_upgrade', 'paid'),
        ('00000000-0000-4000-8000-000000000003', 'o-scale', 2161000, 'scale', 'starter', 'tier_upgrade', 'pending'),
        ('00000000-0000-4000-8000-000000000004', 'o-scale', 600000, 'scale', 'scale', 'domain_renewal', 'paid');
    `)
  })

  afterAll(async () => {
    await pg.close()
  })

  it('maps legacy tiers and payment kinds, makes null and unknown tiers trial, and keeps row counts', async () => {
    await runAll(readMigration(DATA_MIGRATION))

    expect(await tiers()).toEqual({
      'o-enterprise': 'enterprise',
      'o-growth': 'pro_basic',
      'o-junk': 'trial',
      'o-null': 'trial',
      'o-scale': 'pro_advanced',
      'o-scale-timed': 'pro_advanced',
      'o-starter': 'instan',
    })

    const orgs = await pg.query<{ id: string; site_active_until: Date | null }>(
      `SELECT id, site_active_until FROM organization WHERE package_tier = 'pro_advanced' ORDER BY id`,
    )
    const bySite = Object.fromEntries(orgs.rows.map(row => [row.id, row.site_active_until]))
    // Former lifetime Scale gets one year from now; a Scale that already had an expiry keeps it.
    const lifetimeDays = (new Date(bySite['o-scale']!).getTime() - Date.now()) / 86_400_000
    expect(lifetimeDays).toBeGreaterThan(364)
    expect(lifetimeDays).toBeLessThanOrEqual(366)
    const timedDays = (new Date(bySite['o-scale-timed']!).getTime() - Date.now()) / 86_400_000
    expect(timedDays).toBeLessThan(11)

    const payments = await pg.query<{
      id: string
      from_tier: string | null
      payment_kind: string
      snapshot_tier: string
    }>(`SELECT id, snapshot_tier, from_tier, payment_kind FROM subscription_payments ORDER BY id`)
    expect(payments.rows).toEqual([
      {
        id: '00000000-0000-4000-8000-000000000001',
        from_tier: null,
        payment_kind: 'activation',
        snapshot_tier: 'instan',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        from_tier: 'instan',
        payment_kind: 'upgrade',
        snapshot_tier: 'pro_basic',
      },
      {
        id: '00000000-0000-4000-8000-000000000003',
        from_tier: 'instan',
        payment_kind: 'upgrade',
        snapshot_tier: 'pro_advanced',
      },
      {
        id: '00000000-0000-4000-8000-000000000004',
        from_tier: 'pro_advanced',
        payment_kind: 'renewal',
        snapshot_tier: 'pro_advanced',
      },
    ])

    const counts = await pg.query<{ orgs: number; payments: number }>(
      `SELECT (SELECT count(*) FROM organization)::int AS orgs, (SELECT count(*) FROM subscription_payments)::int AS payments`,
    )
    expect(counts.rows[0]).toEqual({ orgs: 7, payments: 4 })
  })

  it('constraints reject legacy identifiers and the new default is trial/activation', async () => {
    await runAll(readMigration(CONSTRAINTS_MIGRATION))

    await expect(
      pg.exec(`UPDATE organization SET package_tier = 'growth' WHERE id = 'o-growth'`),
    ).rejects.toThrow(/organization_package_tier_check/)
    await expect(
      pg.exec(
        `UPDATE subscription_payments SET payment_kind = 'tier_upgrade' WHERE id = '00000000-0000-4000-8000-000000000001'`,
      ),
    ).rejects.toThrow(/subscription_payments_payment_kind_check/)
    await expect(
      pg.exec(
        `UPDATE subscription_payments SET snapshot_tier = 'trial' WHERE id = '00000000-0000-4000-8000-000000000001'`,
      ),
    ).rejects.toThrow(/subscription_payments_snapshot_tier_check/)
    await expect(
      pg.exec(
        `UPDATE subscription_payments SET from_tier = 'scale' WHERE id = '00000000-0000-4000-8000-000000000001'`,
      ),
    ).rejects.toThrow(/subscription_payments_from_tier_check/)

    await pg.exec(
      `INSERT INTO organization (id, name, slug, created_at) VALUES ('o-default', 'H', 'h', now())`,
    )
    const defaulted = await pg.query<{ package_tier: string }>(
      `SELECT package_tier FROM organization WHERE id = 'o-default'`,
    )
    expect(defaulted.rows[0]?.package_tier).toBe('trial')
    await pg.exec(`DELETE FROM organization WHERE id = 'o-default'`)
  })

  it('documented rollback SQL restores the legacy identifiers and drops the constraints', async () => {
    await runAll(ROLLBACK_CONSTRAINTS)
    await runAll(ROLLBACK_DATA)

    expect(await tiers()).toEqual({
      'o-enterprise': 'enterprise',
      'o-growth': 'growth',
      'o-junk': null,
      'o-null': null,
      'o-scale': 'scale',
      'o-scale-timed': 'scale',
      'o-starter': 'starter',
    })

    const payments = await pg.query<{ id: string; payment_kind: string; snapshot_tier: string }>(
      `SELECT id, payment_kind, snapshot_tier FROM subscription_payments ORDER BY id`,
    )
    expect(payments.rows).toEqual([
      {
        id: '00000000-0000-4000-8000-000000000001',
        payment_kind: 'tier_activation',
        snapshot_tier: 'starter',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        payment_kind: 'tier_upgrade',
        snapshot_tier: 'growth',
      },
      {
        id: '00000000-0000-4000-8000-000000000003',
        payment_kind: 'tier_upgrade',
        snapshot_tier: 'scale',
      },
      {
        id: '00000000-0000-4000-8000-000000000004',
        payment_kind: 'domain_renewal',
        snapshot_tier: 'scale',
      },
    ])

    // Old values are accepted again once the constraints are gone.
    await pg.exec(`UPDATE organization SET package_tier = 'growth' WHERE id = 'o-growth'`)
  })
})
