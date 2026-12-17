ALTER TABLE "entries" DROP CONSTRAINT "entries_status_rating_check";--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "rated_on" date;--> statement-breakpoint
UPDATE "entries"
SET "rated_on" = CASE
  WHEN "status" = 'listened' THEN COALESCE(
    "listened_on",
    ("rated_at" AT TIME ZONE 'UTC')::date,
    ("created_at" AT TIME ZONE 'UTC')::date
  )
  ELSE NULL
END;--> statement-breakpoint
ALTER TABLE "entries" DROP COLUMN "rated_at";--> statement-breakpoint
ALTER TABLE "entries" DROP COLUMN "listened_on";--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_status_rating_check" CHECK (("entries"."status" = 'want' and "entries"."rating" is null and "entries"."rated_on" is null) or ("entries"."status" = 'listened' and "entries"."rating" is not null and "entries"."rated_on" is not null));--> statement-breakpoint
CREATE INDEX "entries_user_rated_on_idx" ON "entries" USING btree ("user_id","rated_on");
