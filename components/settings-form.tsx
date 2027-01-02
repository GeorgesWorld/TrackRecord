"use client";

import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import { restoreHiddenSuggestions } from "@/lib/actions/discovery";
import {
  lookForAlbumsInLidarr,
  refreshIntegrationStatus,
  type LidarrBulkResult,
  type LidarrBulkScope,
} from "@/lib/actions/integrations";
import {
  clearLidarrApiKey,
  clearListenBrainzToken,
  clearSubsonicPassword,
  testLidarrSettings,
  testListenBrainzSettings,
  testSubsonicSettings,
  updatePreference,
  type PreferenceUpdate,
} from "@/lib/actions/settings";
import {
  syncSubsonicLibrary,
  type SubsonicSyncResult,
} from "@/lib/actions/subsonic";
import type { SettingsActionState } from "@/lib/actions/types";
import type {
  IntegrationCompleteness,
  IntegrationStatusSummary,
} from "@/lib/integrations/status-types";
import type {
  HomeView,
  PublicSettings,
  ReleaseThreshold,
  SubsonicSyncMode,
} from "@/lib/settings";
import { ThemeSettingControl } from "./theme-setting";

const initialState: SettingsActionState = { status: "idle" };

type PreferenceSaveState = {
  status: "idle" | "saving" | "saved" | "error";
  message?: string;
};

const lidarrBulkFilters: { value: LidarrBulkScope; label: string }[] = [
  { value: "all", label: "All tracked albums" },
  { value: "rated", label: "Rated albums" },
  { value: "listened", label: "Listened" },
  { value: "loved", label: "Loved" },
  { value: "island", label: "Desert Island Disks" },
  { value: "want", label: "Listen Later" },
  { value: "owned", label: "In Vinyl Collection" },
  { value: "wanted", label: "Vinyl Wanted" },
];

const emptyBulkResult: LidarrBulkResult = { status: "idle", message: "" };

const homeViewLabels: { value: HomeView; label: string; hint: string }[] = [
  {
    value: "rating",
    label: "Rating (Descending)",
    hint: "Desert Island Disks, then Loved down to 0.5 stars.",
  },
  {
    value: "recent",
    label: "Recently Rated",
    hint: "Newest ratings first, including albums you re-rated.",
  },
  {
    value: "listen-later",
    label: "Listen Later",
    hint: "Your queue, newest additions first.",
  },
];

const thresholdLabels: { value: ReleaseThreshold; label: string }[] = [
  { value: "3", label: "3 stars and above" },
  { value: "4", label: "4 stars and above" },
  { value: "5", label: "5 stars and above" },
  { value: "loved", label: "Loved (default)" },
  { value: "island", label: "Desert Island Disks only" },
];

const releaseWindowOptions = [1, 3, 6, 12, 18, 24, 36];

const subsonicSyncOptions: { value: SubsonicSyncMode; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "ratings", label: "Album ratings only" },
  {
    value: "ratings-favourites",
    label: "Album ratings + favourite tracks",
  },
];

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";

const labelClasses =
  "mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl border border-line bg-surface/50 p-5 sm:p-6"
    >
      <h2
        id={id}
        className="text-sm font-semibold tracking-[0.22em] uppercase"
      >
        {title}
      </h2>
      {description ? (
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          {description}
        </p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TestAndSave({
  action,
  pending,
  disabled,
  state,
}: {
  action: (formData: FormData) => void;
  pending: boolean;
  disabled?: boolean;
  state: SettingsActionState;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="submit"
        formAction={action}
        disabled={pending || disabled}
        className="rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
      >
        {pending ? "Testing…" : "Test and save"}
      </button>
      {state.status === "saved" ? (
        <p role="status" className="text-[11px] leading-relaxed text-success">
          {state.message}
        </p>
      ) : null}
      {state.status === "error" ? (
        <p role="status" className="text-[11px] leading-relaxed text-danger">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}

function IntegrationCompletenessNote({
  summary,
  label,
  checking,
  pending,
  onRefresh,
}: {
  summary: IntegrationStatusSummary | undefined;
  label: string;
  checking: boolean;
  pending: boolean;
  onRefresh: () => void;
}) {
  if (!summary?.configured) return null;

  const checked = summary.ok + summary.missing + summary.errors;
  const busy = checking || pending;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 bg-ink/30 px-3 py-2 text-[11px] text-muted">
      <p>
        {summary.total === 0
          ? "No albums in your library yet."
          : checked === 0
            ? `Not checked yet — ${summary.total} album${
                summary.total === 1 ? "" : "s"
              } to check.`
            : `${summary.ok}/${summary.total} ${label}`}
        {checked > 0 && summary.missing > 0
          ? ` · ${summary.missing} missing`
          : ""}
        {checked > 0 && summary.errors > 0
          ? ` · ${summary.errors} error${summary.errors === 1 ? "" : "s"}`
          : ""}
        {busy ? " · checking…" : ""}
      </p>
      {summary.total > 0 ? (
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          className="rounded-md border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
        >
          {busy ? "Checking…" : "Refresh"}
        </button>
      ) : null}
    </div>
  );
}

export function SettingsForm({
  settings,
  hiddenSuggestionCount,
  isAdmin,
  integrationStatus,
}: {
  settings: PublicSettings;
  hiddenSuggestionCount: number;
  isAdmin: boolean;
  integrationStatus: IntegrationCompleteness | null;
}) {
  const router = useRouter();
  const [lidarrState, lidarrAction, lidarrPending] = useActionState(
    testLidarrSettings,
    initialState,
  );
  const [listenbrainzState, listenbrainzAction, listenbrainzPending] =
    useActionState(testListenBrainzSettings, initialState);
  const [subsonicState, subsonicAction, subsonicPending] = useActionState(
    testSubsonicSettings,
    initialState,
  );
  const [bulkScope, setBulkScope] = useState<LidarrBulkScope>("all");
  const [bulkResult, setBulkResult] = useState<LidarrBulkResult>(
    emptyBulkResult,
  );
  const [bulkPending, startBulk] = useTransition();
  const [homeView, setHomeView] = useState<HomeView>(settings.homeView);
  const [homeFullWidth, setHomeFullWidth] = useState(settings.homeFullWidth);
  const [releaseThreshold, setReleaseThreshold] =
    useState<ReleaseThreshold>(settings.releaseThreshold);
  const [minListens, setMinListens] = useState(
    settings.recommendationMinListens,
  );
  const [windowMonths, setWindowMonths] = useState(
    settings.newReleaseWindowMonths,
  );
  const [hiddenCount, setHiddenCount] = useState(hiddenSuggestionCount);
  const [restorePending, startRestore] = useTransition();
  const [subsonicSyncMode, setSubsonicSyncMode] = useState<SubsonicSyncMode>(
    settings.subsonicSyncMode,
  );
  const [listenLaterPlaylist, setListenLaterPlaylist] = useState(
    settings.subsonicListenLaterPlaylist,
  );
  const [preferenceState, setPreferenceState] =
    useState<PreferenceSaveState>({ status: "idle" });
  const preferenceQueueRef = useRef(Promise.resolve());
  const preferenceVersionRef = useRef(0);
  const [syncResult, setSyncResult] = useState<SubsonicSyncResult | null>(
    null,
  );
  const [syncPending, startSync] = useTransition();
  const [statusPending, startStatus] = useTransition();
  const statusChecking = integrationStatus?.checking ?? false;

  function savePreference(update: PreferenceUpdate) {
    const version = ++preferenceVersionRef.current;
    setPreferenceState({ status: "saving" });
    preferenceQueueRef.current = preferenceQueueRef.current
      .then(async () => {
        let result: SettingsActionState;
        try {
          result = await updatePreference(update);
        } catch {
          result = {
            status: "error",
            message: "Could not save that preference.",
          };
        }
        if (version !== preferenceVersionRef.current) return;
        setPreferenceState(
          result.status === "error"
            ? {
                status: "error",
                message: result.message ?? "Could not save that preference.",
              }
            : { status: "saved" },
        );
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!statusChecking) return;
    const interval = setInterval(() => router.refresh(), 3000);
    const stop = setTimeout(() => clearInterval(interval), 5 * 60 * 1000);
    return () => {
      clearInterval(interval);
      clearTimeout(stop);
    };
  }, [statusChecking, router]);

  function handleStatusRefresh() {
    startStatus(async () => {
      await refreshIntegrationStatus();
      router.refresh();
    });
  }

  function handleRestore() {
    startRestore(async () => {
      await restoreHiddenSuggestions();
      setHiddenCount(0);
      router.refresh();
    });
  }

  function handleBulkLookup() {
    startBulk(async () => {
      try {
        setBulkResult(await lookForAlbumsInLidarr(bulkScope));
      } catch {
        setBulkResult({
          status: "error",
          message: "Could not reach Lidarr. Check the server and try again.",
        });
      }
    });
  }

  function handleSubsonicSync() {
    startSync(async () => {
      try {
        setSyncResult(await syncSubsonicLibrary(subsonicSyncMode));
      } catch {
        setSyncResult({
          status: "error",
          message: "Could not sync with your music server.",
        });
      }
    });
  }

  const bulkTone =
    bulkResult.status === "error"
      ? "text-danger"
      : bulkResult.status === "done" && (bulkResult.failed ?? 0) > 0
        ? "text-danger"
        : bulkResult.status === "done" && (bulkResult.skipped ?? 0) > 0
          ? "text-muted"
          : "text-success";

  return (
    <form className="space-y-5">
      <div aria-live="polite" className="min-h-5 text-xs">
        {preferenceState.status === "saving" ? (
          <p className="text-muted">Saving…</p>
        ) : null}
        {preferenceState.status === "saved" ? (
          <p className="text-success">Saved</p>
        ) : null}
        {preferenceState.status === "error" ? (
          <p className="text-danger">
            {preferenceState.message ?? "Could not save that preference."}
          </p>
        ) : null}
      </div>

      <Section id="appearance-heading" title="Appearance">
        <ThemeSettingControl />
      </Section>

      <Section
        id="home-heading"
        title="Home"
        description="The view My TrackRecord opens with when no filters are selected."
      >
        <fieldset>
          <legend className="sr-only">Default home view</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {homeViewLabels.map((option) => {
              const active = homeView === option.value;

              return (
                <label
                  key={option.value}
                  className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                    active
                      ? "border-accent/60 bg-accent/10"
                      : "border-line hover:border-line/80"
                  }`}
                >
                  <input
                    type="radio"
                    name="homeView"
                    value={option.value}
                    checked={active}
                    onChange={() => {
                      setHomeView(option.value);
                      savePreference({ key: "homeView", value: option.value });
                    }}
                    className="sr-only"
                  />
                  <span className="block text-sm text-cream">
                    {option.label}
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-muted">
                    {option.hint}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 transition-colors hover:border-line/80">
          <input
            type="checkbox"
            name="homeFullWidth"
            checked={homeFullWidth}
            onChange={(event) => {
              const checked = event.target.checked;
              setHomeFullWidth(checked);
              savePreference({ key: "homeFullWidth", value: checked });
            }}
            className="mt-0.5 size-4 accent-accent"
          />
          <span>
            <span className="block text-sm text-cream">Use full width</span>
            <span className="mt-1 block text-[11px] leading-relaxed text-muted">
              Let My TrackRecord fill the screen, including the Desert Island
              Disks callout, so every card is laid out at the same width.
            </span>
          </span>
        </label>
      </Section>

      <Section
        id="releases-heading"
        title="New Releases"
        description="Albums rated at or above this threshold tell TrackRecord which artists to check. Only releases from the chosen window appear on Track a Record."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="releaseThreshold" className={labelClasses}>
              Threshold
            </label>
            <select
              id="releaseThreshold"
              name="releaseThreshold"
              value={releaseThreshold}
              onChange={(event) => {
                const value = event.target.value as ReleaseThreshold;
                setReleaseThreshold(value);
                savePreference({ key: "releaseThreshold", value });
              }}
              className={inputClasses}
            >
              {thresholdLabels.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="newReleaseWindowMonths" className={labelClasses}>
              Release window
            </label>
            <select
              id="newReleaseWindowMonths"
              name="newReleaseWindowMonths"
              value={windowMonths}
              onChange={(event) => {
                const value = Number(event.target.value);
                setWindowMonths(value);
                savePreference({ key: "newReleaseWindowMonths", value });
              }}
              className={inputClasses}
            >
              {releaseWindowOptions.map((months) => (
                <option key={months} value={months}>
                  {months} month{months === 1 ? "" : "s"}
                  {months === 12 ? " (default)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Section>

      <Section
        id="integrations-heading"
        title="Integrations"
        description="Credentials are stored server-side and are only used for the features you enable. Leave a field blank to disable that integration."
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-base font-semibold tracking-[0.14em] text-cream uppercase">
              ListenBrainz
            </h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="listenbrainzUsername"
                  className={labelClasses}
                >
                  Username
                </label>
                <input
                  id="listenbrainzUsername"
                  name="listenbrainzUsername"
                  defaultValue={settings.listenbrainzUsername}
                  autoComplete="off"
                  className={inputClasses}
                />
              </div>
              <div>
                <label htmlFor="listenbrainzToken" className={labelClasses}>
                  User token (optional)
                </label>
                <input
                  id="listenbrainzToken"
                  name="listenbrainzToken"
                  type="password"
                  placeholder={
                    settings.listenbrainzTokenSet
                      ? "Saved — enter a new token to replace"
                      : "Optional"
                  }
                  autoComplete="off"
                  className={inputClasses}
                />
              </div>
            </div>

            <TestAndSave
              action={listenbrainzAction}
              pending={listenbrainzPending}
              state={listenbrainzState}
            />
            {settings.listenbrainzTokenSet ? (
              <button
                type="submit"
                formAction={clearListenBrainzToken}
                className="mt-2 text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
              >
                Clear saved token
              </button>
            ) : null}

            <div className="mt-4 border-t border-line/70 pt-4">
              <h4 className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
                Recommendations from your scrobbles
              </h4>
              <p className="mt-2 max-w-xl text-[11px] leading-relaxed text-muted/80">
                Albums are suggested once you have scrobbled them at least this
                many times. Hidden suggestions can be restored here.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="recommendationMinListens"
                    className={labelClasses}
                  >
                    Minimum scrobbles
                  </label>
                  <select
                    id="recommendationMinListens"
                    name="recommendationMinListens"
                    value={minListens}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setMinListens(value);
                      savePreference({
                        key: "recommendationMinListens",
                        value,
                      });
                    }}
                    className={inputClasses}
                  >
                    {Array.from({ length: 10 }, (_, index) => index + 1).map(
                      (count) => (
                        <option key={count} value={count}>
                          {count}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div>
                  <span className={labelClasses}>Hidden suggestions</span>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm text-muted">
                      {hiddenCount === 0
                        ? "None hidden."
                        : `${hiddenCount} hidden suggestion${hiddenCount === 1 ? "" : "s"}.`}
                    </p>
                    {hiddenCount > 0 ? (
                      <button
                        type="button"
                        onClick={handleRestore}
                        disabled={restorePending}
                        className="rounded-md border border-line px-3 py-1.5 text-xs text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
                      >
                        {restorePending ? "Restoring…" : "Show them again"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {isAdmin ? (
            <div className="border-t border-line/70 pt-4">
              <h3 className="text-base font-semibold tracking-[0.14em] text-cream uppercase">
                Lidarr
              </h3>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="lidarrUrl" className={labelClasses}>
                    Server address
                  </label>
                  <input
                    id="lidarrUrl"
                    name="lidarrUrl"
                    placeholder="http://lidarr:8686"
                    defaultValue={settings.lidarrUrl}
                    autoComplete="off"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="lidarrApiKey" className={labelClasses}>
                    API key
                  </label>
                  <input
                    id="lidarrApiKey"
                    name="lidarrApiKey"
                    type="password"
                    placeholder={
                      settings.lidarrApiKeySet
                        ? "Saved — enter a new key to replace"
                        : undefined
                    }
                    autoComplete="off"
                    className={inputClasses}
                  />
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted/80">
                New albums are requested automatically when you first add them.
                Missing artists are added unmonitored so only the album is
                searched.
              </p>

              <IntegrationCompletenessNote
                summary={integrationStatus?.lidarr}
                label="albums in Lidarr"
                checking={statusChecking}
                pending={statusPending}
                onRefresh={handleStatusRefresh}
              />

              <TestAndSave
                action={lidarrAction}
                pending={lidarrPending}
                state={lidarrState}
              />
              {settings.lidarrApiKeySet ? (
                <button
                  type="submit"
                  formAction={clearLidarrApiKey}
                  className="mt-2 text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
                >
                  Clear saved key
                </button>
              ) : null}

              <div className="mt-4 border-t border-line/70 pt-4">
                <h4 className="text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
                  Bulk request
                </h4>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <label htmlFor="lidarrBulkScope" className="sr-only">
                    Albums to look for in Lidarr
                  </label>
                  <select
                    id="lidarrBulkScope"
                    value={bulkScope}
                    onChange={(event) =>
                      setBulkScope(event.target.value as LidarrBulkScope)
                    }
                    disabled={bulkPending}
                    className={`${inputClasses} sm:max-w-64`}
                  >
                    {lidarrBulkFilters.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleBulkLookup}
                    disabled={bulkPending}
                    className="shrink-0 rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
                  >
                    {bulkPending ? "Looking…" : "Look for albums in Lidarr"}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted/80">
                  Checks the chosen filter once and requests every album Lidarr is
                  missing. Run it whenever you want a refresh; it never runs
                  automatically.
                </p>
                {bulkResult.status !== "idle" ? (
                  <p
                    role="status"
                    className={`mt-2 max-w-xl text-[11px] leading-relaxed ${bulkTone}`}
                  >
                    {bulkResult.message}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          {isAdmin ? (
            <div className="border-t border-line/70 pt-4">
              <h3 className="text-base font-semibold tracking-[0.14em] text-cream uppercase">
                Subsonic / Navidrome
              </h3>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <label htmlFor="subsonicUrl" className={labelClasses}>
                    Server address
                  </label>
                  <input
                    id="subsonicUrl"
                    name="subsonicUrl"
                    placeholder="https://music.example.com"
                    defaultValue={settings.subsonicUrl}
                    autoComplete="off"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="subsonicUsername" className={labelClasses}>
                    Username
                  </label>
                  <input
                    id="subsonicUsername"
                    name="subsonicUsername"
                    defaultValue={settings.subsonicUsername}
                    autoComplete="off"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="subsonicPassword" className={labelClasses}>
                    Password
                  </label>
                  <input
                    id="subsonicPassword"
                    name="subsonicPassword"
                    type="password"
                    placeholder={
                      settings.subsonicPasswordSet
                        ? "Saved — enter a new password to replace"
                        : undefined
                    }
                    autoComplete="off"
                    className={inputClasses}
                  />
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted/80">
                When saved, album pages check whether the album is already in your
                music server, using the Subsonic search API. Navidrome and other
                Subsonic-compatible servers are supported.
              </p>

              <IntegrationCompletenessNote
                summary={integrationStatus?.subsonic}
                label="albums found on your music server"
                checking={statusChecking}
                pending={statusPending}
                onRefresh={handleStatusRefresh}
              />

              <TestAndSave
                action={subsonicAction}
                pending={subsonicPending}
                state={subsonicState}
              />
              {settings.subsonicPasswordSet ? (
                <button
                  type="submit"
                  formAction={clearSubsonicPassword}
                  className="mt-2 text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
                >
                  Clear saved password
                </button>
              ) : null}

              <div className="mt-4 border-t border-line/70 pt-4">
                <h4 className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Rating Sync
                </h4>
                <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-muted/80">
                  Push album ratings and favourite-track stars to your music
                  server. Stars are only added, never removed.
                </p>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="w-full sm:max-w-72">
                    <label htmlFor="subsonicSyncMode" className={labelClasses}>
                      Sync mode
                    </label>
                    <select
                      id="subsonicSyncMode"
                      name="subsonicSyncMode"
                      value={subsonicSyncMode}
                      onChange={(event) => {
                        const value = event.target.value as SubsonicSyncMode;
                        setSubsonicSyncMode(value);
                        setSyncResult(null);
                        savePreference({
                          key: "subsonicSyncMode",
                          value,
                        });
                      }}
                      className={inputClasses}
                    >
                      {subsonicSyncOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleSubsonicSync}
                    disabled={syncPending || subsonicSyncMode === "off"}
                    className="shrink-0 rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
                  >
                    {syncPending ? "Syncing…" : "Sync now"}
                  </button>
                </div>
                {syncResult ? (
                  <p
                    role="status"
                    className={`mt-2 max-w-xl text-[11px] leading-relaxed ${
                      syncResult.status === "error" ||
                      (syncResult.albumsFailed ?? 0) > 0 ||
                      (syncResult.tracksFailed ?? 0) > 0
                        ? "text-danger"
                        : "text-success"
                    }`}
                  >
                    {syncResult.message}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 border-t border-line/70 pt-4">
                <h4 className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Listen Later playlist
                </h4>
                <label className="mt-3 flex items-start gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    name="subsonicListenLaterPlaylist"
                    checked={listenLaterPlaylist}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setListenLaterPlaylist(checked);
                      savePreference({
                        key: "subsonicListenLaterPlaylist",
                        value: checked,
                      });
                    }}
                    className="mt-0.5 accent-accent"
                  />
                  Keep a “Listen Later” playlist in sync
                </label>
                <p className="mt-2 max-w-xl text-[11px] leading-relaxed text-muted/80">
                  Every album marked Listen Later is added with its tracks in
                  album order. Removing, rating or deleting an album rebuilds
                  the playlist. Test and save applies the change.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </Section>
    </form>
  );
}
