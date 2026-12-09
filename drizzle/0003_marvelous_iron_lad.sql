CREATE TABLE "app_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"home_view" text DEFAULT 'rating' NOT NULL,
	"release_threshold" text DEFAULT 'loved' NOT NULL,
	"listenbrainz_username" text,
	"listenbrainz_token" text,
	"lidarr_url" text,
	"lidarr_api_key" text,
	"subsonic_url" text,
	"subsonic_username" text,
	"subsonic_password" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_settings_home_view_check" CHECK ("app_settings"."home_view" in ('rating', 'recent', 'listen-later')),
	CONSTRAINT "app_settings_release_threshold_check" CHECK ("app_settings"."release_threshold" in ('3', '4', '5', 'loved', 'island'))
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;