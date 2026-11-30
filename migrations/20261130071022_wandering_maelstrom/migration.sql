CREATE INDEX "account_user_id_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE INDEX "invitation_inviter_id_idx" ON "invitation" ("inviter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_organization_id_user_id_idx" ON "member" ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "session_active_organization_id_idx" ON "session" ("active_organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "categories_organization_id_slug_idx" ON "categories" ("organization_id","slug");