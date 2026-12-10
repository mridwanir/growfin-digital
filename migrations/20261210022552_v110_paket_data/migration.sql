-- v1.1.0 (D-11): replace legacy plan identifiers and payment kinds. No customers exist yet, so no
-- transition window is needed. Pure value updates: no rows are inserted or deleted.
UPDATE "organization" SET "package_tier" = CASE "package_tier"
  WHEN 'starter' THEN 'instan'
  WHEN 'growth' THEN 'pro_basic'
  WHEN 'scale' THEN 'pro_advanced'
  ELSE "package_tier" END
WHERE "package_tier" IN ('starter', 'growth', 'scale');--> statement-breakpoint
UPDATE "organization" SET "package_tier" = 'trial'
WHERE "package_tier" IS NULL
   OR "package_tier" NOT IN ('trial', 'instan', 'pro_basic', 'pro_advanced', 'enterprise');--> statement-breakpoint
-- Pro Advanced is now annual; a former lifetime "scale" row gets one year from now.
UPDATE "organization" SET "site_active_until" = now() + interval '365 days'
WHERE "package_tier" = 'pro_advanced' AND "site_active_until" IS NULL;--> statement-breakpoint
UPDATE "subscription_payments" SET "snapshot_tier" = CASE "snapshot_tier"
  WHEN 'starter' THEN 'instan'
  WHEN 'growth' THEN 'pro_basic'
  WHEN 'scale' THEN 'pro_advanced'
  ELSE "snapshot_tier" END;--> statement-breakpoint
UPDATE "subscription_payments" SET "from_tier" = CASE "from_tier"
  WHEN 'starter' THEN 'instan'
  WHEN 'growth' THEN 'pro_basic'
  WHEN 'scale' THEN 'pro_advanced'
  ELSE "from_tier" END
WHERE "from_tier" IS NOT NULL;--> statement-breakpoint
UPDATE "subscription_payments" SET "payment_kind" = CASE "payment_kind"
  WHEN 'tier_activation' THEN 'activation'
  WHEN 'tier_upgrade' THEN 'upgrade'
  WHEN 'domain_renewal' THEN 'renewal'
  ELSE "payment_kind" END;
