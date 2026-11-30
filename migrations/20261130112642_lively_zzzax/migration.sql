ALTER TABLE "orders" RENAME TO "subscription_payments";--> statement-breakpoint
ALTER INDEX "orders_organization_id_idx" RENAME TO "subscription_payments_organization_id_idx";--> statement-breakpoint
ALTER INDEX "orders_user_id_idx" RENAME TO "subscription_payments_user_id_idx";--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "business_type" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "transaction_intent" text DEFAULT 'direct_order' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD COLUMN "from_tier" text;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD COLUMN "payment_kind" text DEFAULT 'tier_activation' NOT NULL;--> statement-breakpoint
UPDATE "subscription_payments" SET "snapshot_tier" = CASE
  WHEN "snapshot_tier" IN ('free', 'free_trial', 'basic', 'instant', 'instan') OR "snapshot_tier" IS NULL THEN 'starter'
  WHEN "snapshot_tier" IN ('pro', 'pro-basic', 'professional', 'pro_annual') THEN 'growth'
  WHEN "snapshot_tier" IN ('pro-advanced', 'pro_custom') THEN 'scale'
  ELSE "snapshot_tier"
END WHERE "snapshot_tier" IS NULL OR "snapshot_tier" IN ('free', 'free_trial', 'basic', 'instant', 'instan', 'pro', 'pro-basic', 'professional', 'pro_annual', 'pro-advanced', 'pro_custom');--> statement-breakpoint
ALTER TABLE "subscription_payments" ALTER COLUMN "snapshot_tier" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "package_tier" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "package_tier" DROP NOT NULL;--> statement-breakpoint
UPDATE "organization" SET
  "status" = CASE WHEN "package_tier" IN ('free', 'free_trial') THEN 'draft' ELSE "status" END,
  "package_tier" = CASE
    WHEN "package_tier" IN ('free', 'free_trial') THEN NULL
    WHEN "package_tier" IN ('basic', 'instant', 'instan') THEN 'starter'
    WHEN "package_tier" IN ('pro', 'pro-basic', 'professional', 'pro_annual') THEN 'growth'
    WHEN "package_tier" IN ('pro-advanced', 'pro_custom') THEN 'scale'
    ELSE "package_tier"
  END
WHERE "package_tier" IN ('free', 'free_trial', 'basic', 'instant', 'instan', 'pro', 'pro-basic', 'professional', 'pro_annual', 'pro-advanced', 'pro_custom');