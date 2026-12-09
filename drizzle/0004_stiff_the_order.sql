CREATE TABLE "discovery_snapshots" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"payload" jsonb NOT NULL,
	"refreshed_at" timestamp with time zone,
	"refreshing_since" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "discovery_snapshots" ADD CONSTRAINT "discovery_snapshots_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;