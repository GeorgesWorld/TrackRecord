import "server-only";

import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { emailLog } from "@/lib/db/schema";
import { getFreshDiscoveryReleases } from "@/lib/discovery";
import { sendEmail } from "@/lib/email/client";
import { getAppUrl, isEmailConfigured } from "@/lib/email/config";
import { renderDigestEmail } from "@/lib/email/templates";
import { createUnsubscribeToken } from "@/lib/email/token";
import { getSettings } from "@/lib/settings";
import { findUserById } from "@/lib/users";

const MAX_RELEASES = 6;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function unsubscribeUrl(userId: string): string {
  const token = createUnsubscribeToken(userId);
  return `${getAppUrl()}/api/notifications/unsubscribe?userId=${encodeURIComponent(
    userId,
  )}&token=${encodeURIComponent(token)}`;
}

async function sentReleaseMbids(userId: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ key: emailLog.dedupeKey })
    .from(emailLog)
    .where(
      and(
        eq(emailLog.userId, userId),
        eq(emailLog.kind, "new-release"),
      ),
    );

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

async function releaseCandidates(userId: string) {
  const [sent, releases] = await Promise.all([
    sentReleaseMbids(userId),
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
  delivered: boolean,
): Promise<void> {
  const rows = [
    { userId, kind: "digest", dedupeKey: dateKey },
    ...releases.map((release) => ({
      userId,
      kind: "new-release",
      dedupeKey: release.mbid,
    })),
    ...(delivered
      ? [{ userId, kind: "delivery", dedupeKey: dateKey }]
      : []),
  ];

  await getDb().insert(emailLog).values(rows).onConflictDoNothing();
}

/**
 * Worker handler: sends one user's daily or weekly new-release digest. Re-runs
 * are no-ops for the same UTC date, so the scheduler can enqueue defensively.
 */
export async function sendDigestForUser(userId: string): Promise<void> {
  if (!isEmailConfigured()) return;

  const user = await findUserById(userId);
  if (!user) return;

  const settings = await getSettings(userId);
  if (settings.emailNotifications === "off") return;

  const dateKey = todayKey();
  if (await digestAlreadyHandled(userId, dateKey)) return;

  const releases = await releaseCandidates(userId);

  if (releases.length === 0) {
    await markDigestHandled(userId, dateKey, [], false);
    return;
  }

  const link = unsubscribeUrl(userId);
  const email = renderDigestEmail({
    username: user.displayName ?? user.username,
    releases,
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

  await markDigestHandled(userId, dateKey, releases, true);
}
