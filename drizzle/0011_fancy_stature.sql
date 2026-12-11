ALTER TABLE "app_settings" DROP COLUMN "email_new_releases";--> statement-breakpoint
ALTER TABLE "app_settings" DROP COLUMN "email_rating_prompts";--> statement-breakpoint
UPDATE "entries" SET "status" = 'want' WHERE "status" = 'listened' AND "rating" IS NULL;--> statement-breakpoint
UPDATE "entries" SET "status" = 'listened' WHERE "status" = 'want' AND "rating" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_status_rating_check" CHECK (("entries"."status" = 'want' and "entries"."rating" is null) or ("entries"."status" = 'listened' and "entries"."rating" is not null));