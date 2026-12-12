ALTER TABLE "albums" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "catalog_number" text;--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "artwork_credit" text;--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "credits_fetched_at" timestamp with time zone;