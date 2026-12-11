CREATE TABLE "email_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "email_notifications" text DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "email_new_releases" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "email_rating_prompts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "email_log_user_kind_key_idx" ON "email_log" USING btree ("user_id","kind","dedupe_key");--> statement-breakpoint
CREATE INDEX "email_log_user_sent_idx" ON "email_log" USING btree ("user_id","sent_at");--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_email_notifications_check" CHECK ("app_settings"."email_notifications" in ('off', 'daily', 'weekly'));