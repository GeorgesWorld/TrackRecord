import { sql } from "drizzle-orm";
import {
  check,
  customType,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  displayName: text("display_name"),
  role: text("role").notNull().default("user"),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => [
  check("users_role_check", sql`${table.role} in ('admin', 'user')`),
]);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [
    index("password_reset_tokens_user_idx").on(table.userId),
  ],
);

/**
 * Admin-created invitations. The token is single-use and expires; a signed-out
 * visitor opens /invite/<token> to choose their username and password.
 */
export const invites = pgTable("invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  email: text("email"),
  role: text("role").notNull().default("user"),
  createdBy: uuid("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
}, (table) => [
  check("invites_role_check", sql`${table.role} in ('admin', 'user')`),
]);

/**
 * Failed sign-in counters, keyed by a hash of client address and username.
 * Five failures block that key for fifteen minutes.
 */
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  firstFailedAt: timestamp("first_failed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  blockedUntil: timestamp("blocked_until", { withTimezone: true }),
});

/**
 * Durable background jobs. Workers claim pending rows with
 * `FOR UPDATE SKIP LOCKED`, so several app replicas can share the queue.
 */
export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<unknown>().notNull(),
    // Optional key that prevents duplicate pending/running work.
    dedupeKey: text("dedupe_key"),
    status: text("status").notNull().default("pending"),
    priority: integer("priority").notNull().default(0),
    runAt: timestamp("run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "jobs_status_check",
      sql`${table.status} in ('pending', 'running', 'succeeded', 'failed')`,
    ),
    index("jobs_claim_idx").on(table.status, table.runAt),
    uniqueIndex("jobs_dedupe_idx")
      .on(table.type, table.dedupeKey)
      .where(
        sql`${table.dedupeKey} is not null and ${table.status} in ('pending', 'running')`,
      ),
  ],
);

/**
 * Tracks which new releases have already been emailed, plus one row per digest
 * date and delivered message. Dedupe keys are scoped per user and kind.
 */
export const emailLog = pgTable(
  "email_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("email_log_user_kind_key_idx").on(
      table.userId,
      table.kind,
      table.dedupeKey,
    ),
    index("email_log_user_sent_idx").on(table.userId, table.sentAt),
  ],
);

export const albums = pgTable(
  "albums",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // MusicBrainz release-group id: pressings collapse into one album. Null for
    // custom entries created without MusicBrainz.
    mbid: text("mbid").unique(),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    artistMbid: text("artist_mbid"),
    year: integer("year"),
    primaryType: text("primary_type"),
    // Manual by default; optional MusicBrainz auto-fill.
    genres: text("genres")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    coverUrl: text("cover_url"),
    // Release-level details used by the Record Wall sleeve.
    label: text("label"),
    catalogNumber: text("catalog_number"),
    artworkCredit: text("artwork_credit"),
    creditsFetchedAt: timestamp("credits_fetched_at", {
      withTimezone: true,
    }),
    // null until the tracklist is fetched, then cached here.
    tracklist: jsonb("tracklist"),
    tracklistFetchedAt: timestamp("tracklist_fetched_at", {
      withTimezone: true,
    }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("albums_artist_idx").on(table.artist)],
);

/** Uploaded album artwork, stored in Postgres so backups include it. */
export const albumArt = pgTable("album_art", {
  albumId: uuid("album_id")
    .primaryKey()
    .references(() => albums.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Last known completeness status per user, album and integration. Refreshed by
 * background checks and individual sync operations.
 */
export const albumIntegrationStatus = pgTable(
  "album_integration_status",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    integration: text("integration").notNull(),
    status: text("status").notNull(),
    detail: text("detail"),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.albumId, table.integration] }),
    check(
      "album_integration_status_integration_check",
      sql`${table.integration} in ('lidarr', 'subsonic')`,
    ),
    check(
      "album_integration_status_status_check",
      sql`${table.status} in ('ok', 'missing', 'error')`,
    ),
  ],
);

export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("want"),
    // 0.5–5.0 half stars, 6.0 heart, 7.0 desert island.
    rating: numeric("rating", { precision: 2, scale: 1 }),
    // The calendar date the album was rated/listened. Null for Listen Later.
    ratedOn: date("rated_on"),
    review: text("review"),
    // Up to 3 entries of { title: string, position: number | null }.
    favouriteTracks: jsonb("favourite_tracks")
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("entries_user_album_unique").on(table.userId, table.albumId),
    index("entries_user_idx").on(table.userId),
    index("entries_user_rated_on_idx").on(table.userId, table.ratedOn),
    check(
      "entries_status_check",
      sql`${table.status} in ('want', 'listened')`,
    ),
    check(
      "entries_rating_check",
      sql`${table.rating} is null or ${table.rating} in (0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 6.0, 7.0)`,
    ),
    check(
      "entries_status_rating_check",
      sql`(${table.status} = 'want' and ${table.rating} is null and ${table.ratedOn} is null) or (${table.status} = 'listened' and ${table.rating} is not null and ${table.ratedOn} is not null)`,
    ),
    check(
      "entries_favourite_tracks_check",
      sql`jsonb_array_length(${table.favouriteTracks}) <= 3`,
    ),
  ],
);

/**
 * Physical/digital collection membership, independent of whether the album
 * has been listened to or rated. One status per album for now:
 *   owned  = displayed as "In Vinyl Collection"
 *   wanted = displayed as "Vinyl Wanted"
 */
export const collectionItems = pgTable(
  "collection_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    format: text("format").notNull().default("vinyl"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("collection_items_user_album_unique").on(
      table.userId,
      table.albumId,
    ),
    index("collection_items_user_idx").on(table.userId),
    check(
      "collection_items_status_check",
      sql`${table.status} in ('owned', 'wanted')`,
    ),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (table) => [uniqueIndex("tags_user_name_unique").on(table.userId, table.name)],
);

export const entryTags = pgTable(
  "entry_tags",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => entries.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.entryId, table.tagId] }),
    index("entry_tags_tag_idx").on(table.tagId),
  ],
);

/**
 * Account-level preferences and integration credentials. One row per user,
 * created on first save. Credentials are server-only and never serialised into
 * client components.
 */
export const appSettings = pgTable(
  "app_settings",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    homeView: text("home_view").notNull().default("rating"),
    homeFullWidth: boolean("home_full_width").notNull().default(false),
    releaseThreshold: text("release_threshold").notNull().default("loved"),
    newReleaseWindowMonths: integer("new_release_window_months")
      .notNull()
      .default(12),
    recommendationMinListens: integer("recommendation_min_listens")
      .notNull()
      .default(3),
    listenbrainzUsername: text("listenbrainz_username"),
    listenbrainzToken: text("listenbrainz_token"),
    lidarrUrl: text("lidarr_url"),
    lidarrApiKey: text("lidarr_api_key"),
    subsonicUrl: text("subsonic_url"),
    subsonicUsername: text("subsonic_username"),
    subsonicPassword: text("subsonic_password"),
    subsonicSyncMode: text("subsonic_sync_mode").notNull().default("off"),
    subsonicListenLaterPlaylist: boolean("subsonic_listen_later_playlist")
      .notNull()
      .default(false),
    emailNotifications: text("email_notifications").notNull().default("off"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "app_settings_home_view_check",
      sql`${table.homeView} in ('rating', 'recent', 'listen-later')`,
    ),
    check(
      "app_settings_release_threshold_check",
      sql`${table.releaseThreshold} in ('3', '4', '5', 'loved', 'island')`,
    ),
    check(
      "app_settings_recommendation_min_listens_check",
      sql`${table.recommendationMinListens} between 1 and 10`,
    ),
    check(
      "app_settings_new_release_window_months_check",
      sql`${table.newReleaseWindowMonths} between 1 and 60`,
    ),
    check(
      "app_settings_subsonic_sync_mode_check",
      sql`${table.subsonicSyncMode} in ('off', 'ratings', 'ratings-favourites')`,
    ),
    check(
      "app_settings_email_notifications_check",
      sql`${table.emailNotifications} in ('off', 'daily', 'weekly')`,
    ),
  ],
);

/**
 * Last discovery result per user, so Track a Record can render from the
 * database instead of waiting on ListenBrainz and MusicBrainz. `refreshedAt`
 * stays null until the first successful refresh; `refreshingSince` claims a
 * refresh so parallel page loads do not start duplicates.
 */
export const discoverySnapshots = pgTable("discovery_snapshots", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  payload: jsonb("payload").notNull(),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
  refreshingSince: timestamp("refreshing_since", { withTimezone: true }),
});

/**
 * Release groups the user has hidden from discovery. Rows are matched on the
 * MusicBrainz release-group id and shared by both suggestion lists.
 */
export const dismissedSuggestions = pgTable(
  "dismissed_suggestions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mbid: text("mbid").notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.mbid] })],
);

export type User = typeof users.$inferSelect;
export type Album = typeof albums.$inferSelect;
export type Entry = typeof entries.$inferSelect;
export type CollectionItem = typeof collectionItems.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
