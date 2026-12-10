CREATE TABLE "dismissed_suggestions" (
	"user_id" uuid NOT NULL,
	"mbid" text NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_until" timestamp with time zone,
	CONSTRAINT "dismissed_suggestions_user_id_mbid_pk" PRIMARY KEY("user_id","mbid")
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "recommendation_min_listens" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "dismissed_suggestions" ADD CONSTRAINT "dismissed_suggestions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_recommendation_min_listens_check" CHECK ("app_settings"."recommendation_min_listens" between 1 and 10);