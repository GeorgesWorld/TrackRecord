"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import {
  saveNotificationSettings,
  sendTestEmail,
} from "@/lib/actions/notifications";
import type { SettingsActionState } from "@/lib/actions/types";
import type { EmailFrequency } from "@/lib/settings";

const initialState: SettingsActionState = { status: "idle" };

const labelClasses =
  "mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase";
const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const buttonClasses =
  "rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50";

function Message({ state }: { state: SettingsActionState }) {
  if (state.status !== "saved" && state.status !== "error") return null;
  return (
    <p
      role="status"
      className={`text-[11px] leading-relaxed ${
        state.status === "saved" ? "text-success" : "text-danger"
      }`}
    >
      {state.message}
    </p>
  );
}

export function EmailSettingsForm({
  email,
  frequency,
  newReleases,
  ratingPrompts,
  configured,
}: {
  email: string;
  frequency: EmailFrequency;
  newReleases: boolean;
  ratingPrompts: boolean;
  configured: boolean;
}) {
  const router = useRouter();
  const [frequencyValue, setFrequencyValue] =
    useState<EmailFrequency>(frequency);
  const [saveState, saveAction, savePending] = useActionState(
    saveNotificationSettings,
    initialState,
  );
  const [testState, testAction, testPending] = useActionState(
    sendTestEmail,
    initialState,
  );

  useEffect(() => {
    if (saveState.status === "saved") router.refresh();
  }, [saveState, router]);

  return (
    <form action={saveAction} className="space-y-4">
      <div>
        <p className={labelClasses}>Send to</p>
        <p className="text-sm text-cream">{email}</p>
        <p className="mt-1 text-[11px] text-muted">
          Change your address under Account.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="emailNotifications" className={labelClasses}>
            Frequency
          </label>
          <select
            id="emailNotifications"
            name="emailNotifications"
            value={frequencyValue}
            onChange={(event) =>
              setFrequencyValue(event.target.value as EmailFrequency)
            }
            className={inputClasses}
          >
            <option value="off">Off</option>
            <option value="daily">Daily digest</option>
            <option value="weekly">Weekly digest (Mondays)</option>
          </select>
        </div>

        <fieldset className="space-y-2">
          <legend className={labelClasses}>Include</legend>
          <label className="flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              name="emailNewReleases"
              defaultChecked={newReleases}
              className="mt-0.5 accent-accent"
            />
            New releases from artists you love
          </label>
          <label className="flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              name="emailRatingPrompts"
              defaultChecked={ratingPrompts}
              className="mt-0.5 accent-accent"
            />
            Rating prompts for albums you listened to
          </label>
        </fieldset>
      </div>

      {!configured ? (
        <p className="rounded-lg border border-island/30 bg-island/10 px-3 py-2 text-[11px] leading-relaxed text-island">
          Email delivery is not configured on this server yet. Your choices are
          saved and take effect once the administrator sets up SMTP.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={savePending}
          className={buttonClasses}
        >
          {savePending ? "Saving…" : "Save email settings"}
        </button>
        <button
          type="submit"
          formAction={testAction}
          disabled={!configured || testPending}
          className={buttonClasses}
        >
          {testPending ? "Sending…" : "Send test email"}
        </button>
        <Message state={saveState} />
        <Message state={testState} />
      </div>
    </form>
  );
}
