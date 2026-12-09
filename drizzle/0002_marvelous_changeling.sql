ALTER TABLE "entries" ADD COLUMN "rated_at" timestamp with time zone;
--> statement-breakpoint
-- Backfill rating timestamps for existing entries. `updated_at` is the best
-- available approximation for when the rating was last touched.
UPDATE "entries" SET "rated_at" = "updated_at" WHERE "rating" IS NOT NULL;
