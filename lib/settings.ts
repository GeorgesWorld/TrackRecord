import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import { decryptSecret } from "@/lib/crypto/credentials";
import type { LibrarySort, LibraryView } from "@/lib/library";

export const homeViewOptions = ["rating", "recent", "listen-later"] as const;

export type HomeView = (typeof homeViewOptions)[number];

export const releaseThresholds = ["3", "4", "5", "loved", "island"] as const;

export type ReleaseThreshold = (typeof releaseThresholds)[number];

export const subsonicSyncModes = [
  "off",
  "ratings",
  "ratings-favourites",
] as const;

export type SubsonicSyncMode = (typeof subsonicSyncModes)[number];

export const emailFrequencies = ["off", "daily", "weekly"] as const;

export type EmailFrequency = (typeof emailFrequencies)[number];

export type Settings = {
  homeView: HomeView;
  homeFullWidth: boolean;
  releaseThreshold: ReleaseThreshold;
  newReleaseWindowMonths: number;
  recommendationMinListens: number;
  listenbrainzUsername: string;
  listenbrainzToken: string;
  lidarrUrl: string;
  lidarrApiKey: string;
  subsonicUrl: string;
  subsonicUsername: string;
  subsonicPassword: string;
  subsonicSyncMode: SubsonicSyncMode;
  subsonicListenLaterPlaylist: boolean;
  emailNotifications: EmailFrequency;
};

export type PublicSettings = Omit<
  Settings,
  "listenbrainzToken" | "lidarrApiKey" | "subsonicPassword"
> & {
  listenbrainzTokenSet: boolean;
  lidarrApiKeySet: boolean;
  subsonicPasswordSet: boolean;
};

export const defaultSettings: Settings = {
  homeView: "rating",
  homeFullWidth: false,
  releaseThreshold: "loved",
  newReleaseWindowMonths: 12,
  recommendationMinListens: 3,
  listenbrainzUsername: "",
  listenbrainzToken: "",
  lidarrUrl: "",
  lidarrApiKey: "",
  subsonicUrl: "",
  subsonicUsername: "",
  subsonicPassword: "",
  subsonicSyncMode: "off",
  subsonicListenLaterPlaylist: false,
  emailNotifications: "off",
};

export function isHomeView(value: unknown): value is HomeView {
  return (
    typeof value === "string" &&
    (homeViewOptions as readonly string[]).includes(value)
  );
}

export function isReleaseThreshold(
  value: unknown,
): value is ReleaseThreshold {
  return (
    typeof value === "string" &&
    (releaseThresholds as readonly string[]).includes(value)
  );
}

export function isSubsonicSyncMode(
  value: unknown,
): value is SubsonicSyncMode {
  return (
    typeof value === "string" &&
    (subsonicSyncModes as readonly string[]).includes(value)
  );
}

export function isEmailFrequency(
  value: unknown,
): value is EmailFrequency {
  return (
    typeof value === "string" &&
    (emailFrequencies as readonly string[]).includes(value)
  );
}

/** Maps the saved home preset onto the library view and sort it represents. */
export function homeViewParams(view: HomeView): {
  view: LibraryView;
  sort: LibrarySort;
} {
  switch (view) {
    case "recent":
      return { view: "listened", sort: "rated" };
    case "listen-later":
      return { view: "want", sort: "added" };
    case "rating":
    default:
      return { view: "listened", sort: "rating" };
  }
}

export async function getSettings(userId: string): Promise<Settings> {
  const row = await getDb().query.appSettings.findFirst({
    where: eq(appSettings.userId, userId),
  });

  if (!row) return defaultSettings;

  return {
    homeView: isHomeView(row.homeView) ? row.homeView : "rating",
    homeFullWidth: row.homeFullWidth ?? false,
    releaseThreshold: isReleaseThreshold(row.releaseThreshold)
      ? row.releaseThreshold
      : "loved",
    recommendationMinListens: Math.min(
      10,
      Math.max(1, row.recommendationMinListens ?? 3),
    ),
    newReleaseWindowMonths: Math.min(
      60,
      Math.max(1, row.newReleaseWindowMonths ?? 12),
    ),
    listenbrainzUsername: row.listenbrainzUsername ?? "",
    listenbrainzToken: decryptSecret(row.listenbrainzToken),
    lidarrUrl: row.lidarrUrl ?? "",
    lidarrApiKey: decryptSecret(row.lidarrApiKey),
    subsonicUrl: row.subsonicUrl ?? "",
    subsonicUsername: row.subsonicUsername ?? "",
    subsonicPassword: decryptSecret(row.subsonicPassword),
    subsonicSyncMode: isSubsonicSyncMode(row.subsonicSyncMode)
      ? row.subsonicSyncMode
      : "off",
    subsonicListenLaterPlaylist: row.subsonicListenLaterPlaylist,
    emailNotifications: isEmailFrequency(row.emailNotifications)
      ? row.emailNotifications
      : "off",
  };
}

export async function getPublicSettings(
  userId: string,
): Promise<PublicSettings> {
  const settings = await getSettings(userId);
  const {
    listenbrainzToken,
    lidarrApiKey,
    subsonicPassword,
    ...rest
  } = settings;

  return {
    ...rest,
    listenbrainzTokenSet: Boolean(listenbrainzToken),
    lidarrApiKeySet: Boolean(lidarrApiKey),
    subsonicPasswordSet: Boolean(subsonicPassword),
  };
}
