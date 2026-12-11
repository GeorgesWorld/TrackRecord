import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { albums, emailLog, entries } from "@/lib/db/schema";
import { getFreshDiscoveryReleases } from "@/lib/discovery";
import { sendEmail } from "@/lib/email/client";
import { getAppUrl, isEmailConfigured } from "@/lib/email/config";
import { renderDigestEmail } from "@/lib/email/templates";
import { createUnsubscribeToken } from "@/lib/email/token";
import { getSettings } from "@/lib/settings";
import { findUserById } from "@/lib/users";

const MAX_RELEASES = 6;
const MAX_PROMPTS = 6;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function unsubscribeUrl(userId: string): string {
  const token = createUnsubscribeToken(userId);
  return `${getAppUrl()}/api/notifications/unsubscribe?userId=${encodeURIComponent(
    userId,
  )}&token=${encodeURIComponent(token)}`;
}

async function loggedKeys(userId: string, kind: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ key: emailLog.dedupeKey })
    .from(emailLog)
    .where(and(eq(emailLog.userId, userId), eq(emailLog.kind, kind)));

  return new Set(rows.map((row) => row.key));
}

async function digestAlreadyHandled(
  userId: string,
  dateKey: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: emailLog.id })
    .from(emailLog)
    .where(
      and(
        eq(emailLog.userId, userId),
        eq(emailLog.kind, "digest"),
        eq(emailLog.dedupeKey, dateKey),
      ),
    )
    .limit(1);

  return Boolean(row);
}

async function ratingPromptCandidates(userId: string) {
  const prompted = await loggedKeys(userId, "rating-prompt");

  const rows = await getDb()
    .select({
      albumId: albums.id,
      title: albums.title,
      artist: albums.artist,
      year: albums.year,
      coverUrl: albums.coverUrl,
    })
    .from(entries)
    .innerJoin(albums, eq(entries.albumId, albums.id))
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.status, "listened"),
        isNull(entries.rating),
      ),
    )
    .orderBy(
      sql`${entries.listenedOn} desc nulls last`,
      sql`${entries.updatedAt} desc`,
    )
    .limit(MAX_PROMPTS * 2);

  return rows
    .filter((row) => !prompted.has(row.albumId))
    .slice(0, MAX_PROMPTS);
}

async function releaseCandidates(userId: string, enabled: boolean) {
  if (!enabled) return [];

  const [sent, releases] = await Promise.all([
    loggedKeys(userId, "new-release"),
    getFreshDiscoveryReleases(userId),
  ]);

  return releases
    .filter((release) => !sent.has(release.mbid))
    .slice(0, MAX_RELEASES)
    .map((release) => ({
      mbid: release.mbid,
      title: release.title,
      artist: release.artist,
      year: release.year,
      coverUrl: release.coverUrl || null,
    }));
}

async function markDigestHandled(
  userId: string,
  dateKey: string,
  releases: { mbid: string }[],
  prompts: { albumId: string }[],
): Promise<void> {
  const rows = [
    { userId, kind: "digest", dedupeKey: dateKey },
    ...releases.map((release) => ({
      userId,
      kind: "new-release",
      dedupeKey: release.mbid,
    })),
    ...prompts.map((prompt) => ({
      userId,
      kind: "rating-prompt",
      dedupeKey: prompt.albumId,
    })),
  ];

  await getDb().insert(emailLog).values(rows).onConflictDoNothing();
}

/**
 * Worker handler: sends one user's daily or weekly digest. Re-runs are no-ops
 * for the same UTC date, so the scheduler can enqueue defensively.
 */
export async function sendDigestForUser(userId: string): Promise<void> {
  if (!isEmailConfigured()) return;

  const user = await findUserById(userId);
  if (!user) return;

  const settings = await getSettings(userId);
  if (settings.emailNotifications === "off") return;

  const dateKey = todayKey();
  if (await digestAlreadyHandled(userId, dateKey)) return;

  const [releases, prompts] = await Promise.all([
    releaseCandidates(userId, settings.emailNewReleases),
    settings.emailRatingPrompts
      ? ratingPromptCandidates(userId)
      : Promise.resolve([]),
  ]);

  if (releases.length === 0 && prompts.length === 0) {
    await markDigestHandled(userId, dateKey, [], []);
    return;
  }

  const link = unsubscribeUrl(userId);
  const email = renderDigestEmail({
    username: user.displayName ?? user.username,
    releases,
    prompts,
    appUrl: getAppUrl(),
    unsubscribeUrl: link,
  });

  await sendEmail({
    to: user.email,
    subject: email.subject,
    text: email.text,
    html: email.html,
    headers: {
      "List-Unsubscribe": `<${link}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });

  await markDigestHandled(userId, dateKey, releases, prompts);
  await getDb()
    .insert(emailLog)
    .values({ userId, kind: "delivery", dedupeKey: dateKey })
    .onConflictDoNothing();
}
