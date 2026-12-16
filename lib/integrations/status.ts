import { and, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import {
  albumIntegrationStatus,
  albums,
  entries,
  jobs,
} from "@/lib/db/schema";
import { checkAlbumInLidarr } from "@/lib/integrations/lidarr";
import { lookupAlbumOnSubsonic } from "@/lib/integrations/subsonic";
import type {
  IntegrationCompleteness,
  IntegrationName,
  IntegrationStatus,
  IntegrationStatusSummary,
} from "@/lib/integrations/status-types";
import { enqueueJob } from "@/lib/jobs/queue";
import { getSettings } from "@/lib/settings";
import { isAdminUser } from "@/lib/users";

function emptySummary(configured: boolean): IntegrationStatusSummary {
  return {
    configured,
    total: 0,
    ok: 0,
    missing: 0,
    errors: 0,
    lastCheckedAt: null,
  };
}

export async function recordIntegrationStatus(
  userId: string,
  albumId: string,
  integration: IntegrationName,
  status: IntegrationStatus,
  detail?: string | null,
): Promise<void> {
  const now = new Date();
  const values = {
    status,
    detail: detail ? detail.slice(0, 500) : null,
    checkedAt: now,
  };

  await getDb()
    .insert(albumIntegrationStatus)
    .values({
      userId,
      albumId,
      integration,
      ...values,
    })
    .onConflictDoUpdate({
      target: [
        albumIntegrationStatus.userId,
        albumIntegrationStatus.albumId,
        albumIntegrationStatus.integration,
      ],
      set: values,
    });
}

export async function getIntegrationCompleteness(
  userId: string,
): Promise<IntegrationCompleteness> {
  const db = getDb();

  const [settings, albumRows, statusRows, checkingRows] = await Promise.all([
    getSettings(userId),
    db
      .select({
        albumId: albums.id,
        mbid: albums.mbid,
        artistMbid: albums.artistMbid,
      })
      .from(entries)
      .innerJoin(albums, eq(entries.albumId, albums.id))
      .where(eq(entries.userId, userId)),
    db
      .select({
        albumId: albumIntegrationStatus.albumId,
        integration: albumIntegrationStatus.integration,
        status: albumIntegrationStatus.status,
        checkedAt: albumIntegrationStatus.checkedAt,
      })
      .from(albumIntegrationStatus)
      .where(eq(albumIntegrationStatus.userId, userId)),
    db
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        and(
          eq(jobs.type, "integrations.check-status"),
          sql`${jobs.payload}->>'userId' = ${userId}`,
          inArray(jobs.status, ["pending", "running"]),
        ),
      )
      .limit(1),
  ]);

  const lidarrConfigured = Boolean(settings.lidarrUrl && settings.lidarrApiKey);
  const subsonicConfigured = Boolean(
    settings.subsonicUrl &&
      settings.subsonicUsername &&
      settings.subsonicPassword,
  );

  const lidarr = emptySummary(lidarrConfigured);
  const subsonic = emptySummary(subsonicConfigured);

  const statusMaps: Record<
    IntegrationName,
    Map<string, { status: string; checkedAt: Date }>
  > = {
    lidarr: new Map(),
    subsonic: new Map(),
  };
  let lidarrCheckedAt: Date | null = null;
  let subsonicCheckedAt: Date | null = null;

  for (const row of statusRows) {
    if (row.integration !== "lidarr" && row.integration !== "subsonic") {
      continue;
    }
    statusMaps[row.integration].set(row.albumId, {
      status: row.status,
      checkedAt: row.checkedAt,
    });
    if (row.integration === "lidarr") {
      if (!lidarrCheckedAt || row.checkedAt > lidarrCheckedAt) {
        lidarrCheckedAt = row.checkedAt;
      }
    } else if (!subsonicCheckedAt || row.checkedAt > subsonicCheckedAt) {
      subsonicCheckedAt = row.checkedAt;
    }
  }

  for (const row of albumRows) {
    if (row.mbid && row.artistMbid) {
      lidarr.total += 1;
      const status = statusMaps.lidarr.get(row.albumId)?.status;
      if (status === "ok") lidarr.ok += 1;
      else if (status === "missing") lidarr.missing += 1;
      else if (status === "error") lidarr.errors += 1;
    }

    subsonic.total += 1;
    const status = statusMaps.subsonic.get(row.albumId)?.status;
    if (status === "ok") subsonic.ok += 1;
    else if (status === "missing") subsonic.missing += 1;
    else if (status === "error") subsonic.errors += 1;
  }

  lidarr.lastCheckedAt = lidarrCheckedAt?.toISOString() ?? null;
  subsonic.lastCheckedAt = subsonicCheckedAt?.toISOString() ?? null;

  return {
    lidarr,
    subsonic,
    checking: checkingRows.length > 0,
  };
}

export async function scheduleIntegrationStatusCheck(
  userId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const settings = await getSettings(userId);
  const configured =
    Boolean(settings.lidarrUrl && settings.lidarrApiKey) ||
    Boolean(
      settings.subsonicUrl &&
        settings.subsonicUsername &&
        settings.subsonicPassword,
    );
  if (!configured) return;

  try {
    await enqueueJob(
      "integrations.check-status",
      { userId },
      { dedupeKey: `integration-status:${userId}` },
    );
  } catch (error) {
    console.error("Could not queue integration status check", error);
  }
}

/** Worker handler: checks every library album against configured integrations. */
export async function checkIntegrationStatusForUser(
  userId: string,
): Promise<void> {
  if (!(await isAdminUser(userId))) return;

  const settings = await getSettings(userId);
  const lidarrConfigured = Boolean(settings.lidarrUrl && settings.lidarrApiKey);
  const subsonicConfigured = Boolean(
    settings.subsonicUrl &&
      settings.subsonicUsername &&
      settings.subsonicPassword,
  );
  if (!lidarrConfigured && !subsonicConfigured) return;

  const rows = await getDb()
    .select({
      albumId: albums.id,
      title: albums.title,
      artist: albums.artist,
      mbid: albums.mbid,
      artistMbid: albums.artistMbid,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(eq(entries.userId, userId));

  for (const row of rows) {
    if (lidarrConfigured && row.mbid && row.artistMbid) {
      try {
        const present = await checkAlbumInLidarr(settings, row.mbid);
        await recordIntegrationStatus(
          userId,
          row.albumId,
          "lidarr",
          present ? "ok" : "missing",
          present ? null : "Not in Lidarr.",
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Lidarr check failed.";
        console.error("Lidarr status check failed", row.title, message);
        await recordIntegrationStatus(
          userId,
          row.albumId,
          "lidarr",
          "error",
          message,
        );
      }
    }

    if (subsonicConfigured) {
      try {
        const result = await lookupAlbumOnSubsonic(settings, {
          title: row.title,
          artist: row.artist,
        });
        if (result.status === "found") {
          await recordIntegrationStatus(
            userId,
            row.albumId,
            "subsonic",
            "ok",
            null,
          );
        } else if (result.status === "not-found") {
          await recordIntegrationStatus(
            userId,
            row.albumId,
            "subsonic",
            "missing",
            "Not found on the music server.",
          );
        } else if (result.status === "error") {
          await recordIntegrationStatus(
            userId,
            row.albumId,
            "subsonic",
            "error",
            result.message,
          );
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Music server check failed.";
        console.error("Music server status check failed", row.title, message);
        await recordIntegrationStatus(
          userId,
          row.albumId,
          "subsonic",
          "error",
          message,
        );
      }
    }
  }
}
