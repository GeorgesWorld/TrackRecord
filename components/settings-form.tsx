"use client";

import { useActionState } from "react";

import { saveSettings } from "@/lib/actions/settings";
import type { SettingsActionState } from "@/lib/actions/types";
import type { Settings } from "@/lib/settings";

const initialState: SettingsActionState = { status: "idle" };

const homeViewLabels: { value: string; label: string; hint: string }[] = [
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

const thresholdLabels: { value: string; label: string }[] = [
  { value: "3", label: "3 stars and above" },
  { value: "4", label: "4 stars and above" },
  { value: "5", label: "5 stars and above" },
  { value: "loved", label: "Loved (default)" },
  { value: "island", label: "Desert Island Disks only" },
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

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, formAction, pending] = useActionState(
    saveSettings,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <Section
        id="home-heading"
        title="Home"
        description="The view My TrackRecord opens with when no filters are selected."
      >
        <fieldset>
          <legend className="sr-only">Default home view</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {homeViewLabels.map((option) => {
              const active = settings.homeView === option.value;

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
                    defaultChecked={active}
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
      </Section>

      <Section
        id="releases-heading"
        title="New release alerts"
        description="Albums rated at or above this threshold tell TrackRecord which artists to check for new releases. Alerts appear on the Track a Record page."
      >
        <label htmlFor="releaseThreshold" className={labelClasses}>
          Threshold
        </label>
        <select
          id="releaseThreshold"
          name="releaseThreshold"
          defaultValue={settings.releaseThreshold}
          className={inputClasses}
        >
          {thresholdLabels.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Section>

      <Section
        id="integrations-heading"
        title="Integrations"
        description="Credentials are stored server-side and are only used for the features you enable. Leave a field blank to disable that integration."
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-medium tracking-[0.16em] text-cream uppercase">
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
                  defaultValue={settings.listenbrainzToken}
                  autoComplete="off"
                  className={inputClasses}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-line/70 pt-4">
            <h3 className="text-xs font-medium tracking-[0.16em] text-cream uppercase">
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
                  defaultValue={settings.lidarrApiKey}
                  autoComplete="off"
                  className={inputClasses}
                />
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted/80">
              Once saved, every album page gets a Request in Lidarr action.
              Missing artists are added unmonitored so only the requested album
              is searched.
            </p>
          </div>

          <div className="border-t border-line/70 pt-4">
            <h3 className="text-xs font-medium tracking-[0.16em] text-cream uppercase">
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
                  defaultValue={settings.subsonicPassword}
                  autoComplete="off"
                  className={inputClasses}
                />
              </div>
            </div>
          </div>
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save settings"}
        </button>
        {state.status === "saved" ? (
          <p className="text-xs text-success">{state.message}</p>
        ) : null}
        {state.status === "error" ? (
          <p className="text-xs text-danger">{state.message}</p>
        ) : null}
      </div>
    </form>
  );
}
