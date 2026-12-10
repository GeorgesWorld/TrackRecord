ALTER TABLE "app_settings" ADD COLUMN "new_release_window_months" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "dismissed_suggestions" DROP COLUMN "dismissed_until";--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_new_release_window_months_check" CHECK ("app_settings"."new_release_window_months" between 1 and 60);