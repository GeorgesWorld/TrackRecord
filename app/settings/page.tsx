import type { Metadata } from "next";

import { AccountSettings } from "@/components/account-settings";
import { EmailSettingsForm } from "@/components/email-settings-form";
import { ImportForm } from "@/components/import-form";
import { SettingsForm } from "@/components/settings-form";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/session";
import { getHiddenSuggestionCount } from "@/lib/discovery";
import { isEmailConfigured } from "@/lib/email/config";
import {
  getIntegrationCompleteness,
  scheduleIntegrationStatusCheck,
} from "@/lib/integrations/status";
import { getPublicSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const user = await requireUser();
  const [settings, hiddenSuggestionCount, integrationStatus] =
    await Promise.all([
      getPublicSettings(user.id),
      getHiddenSuggestionCount(user.id),
      user.role === "admin"
        ? getIntegrationCompleteness(user.id)
        : Promise.resolve(null),
    ]);

  if (user.role === "admin" && integrationStatus && !integrationStatus.checking) {
    const needsLidarr =
      integrationStatus.lidarr.configured &&
      integrationStatus.lidarr.total > 0 &&
      integrationStatus.lidarr.ok +
        integrationStatus.lidarr.missing +
        integrationStatus.lidarr.errors <
        integrationStatus.lidarr.total;
    const needsSubsonic =
      integrationStatus.subsonic.configured &&
      integrationStatus.subsonic.total > 0 &&
      integrationStatus.subsonic.ok +
        integrationStatus.subsonic.missing +
        integrationStatus.subsonic.errors <
        integrationStatus.subsonic.total;

    if (needsLidarr || needsSubsonic) {
      await scheduleIntegrationStatusCheck(user.id);
      integrationStatus.checking = true;
    }
  }

  // Lidarr and Subsonic are admin-only, so regular users never receive even
  // the non-secret connection details in the page payload.
  const visibleSettings =
    user.role === "admin"
      ? settings
      : {
          ...settings,
          lidarrUrl: "",
          lidarrApiKeySet: false,
          subsonicUrl: "",
          subsonicUsername: "",
          subsonicPasswordSet: false,
          subsonicSyncMode: "off" as const,
        };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 sm:px-10">
      <SiteHeader />

      <main className="flex-1 pb-24">
        <p className="text-xs font-medium tracking-[0.22em] text-accent uppercase">
          Preferences
        </p>
        <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">
          Settings
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Choose how My TrackRecord opens, set your release threshold, and
          connect the services you use.
        </p>

        <div className="mt-5">
          <SettingsForm
            settings={visibleSettings}
            hiddenSuggestionCount={hiddenSuggestionCount}
            isAdmin={user.role === "admin"}
            integrationStatus={integrationStatus}
          />
        </div>

        <section
          aria-labelledby="email-heading"
          className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6"
        >
          <h2
            id="email-heading"
            className="text-sm font-semibold tracking-[0.22em] uppercase"
          >
            Email notifications
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Get a digest of new releases from artists you rate highly. Emails
            are optional and off by default.
          </p>
          <div className="mt-4">
            <EmailSettingsForm
              email={user.email}
              frequency={settings.emailNotifications}
              configured={isEmailConfigured()}
            />
          </div>
        </section>

        <section
          aria-labelledby="import-heading"
          className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6"
        >
          <h2
            id="import-heading"
            className="text-sm font-semibold tracking-[0.22em] uppercase"
          >
            Import
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Import albums and entries from a CSV file. Rows with a MusicBrainz
            release-group ID are matched exactly; rows without one are searched
            by artist and title. The full format is documented in{" "}
            <code className="rounded bg-ink/60 px-1 py-0.5 text-[11px]">
              docs/csv-import.md
            </code>
            .
          </p>
          <div className="mt-4">
            <ImportForm />
          </div>

          <div className="mt-6 border-t border-line/70 pt-4">
            <h3
              id="export-heading"
              className="text-xs font-semibold tracking-[0.16em] text-muted uppercase"
            >
              Export
            </h3>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
              Download every entry as a CSV in the same format used by import.
            </p>
            <a
              href="/api/export"
              download
              className="mt-3 inline-flex rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
            >
              Export CSV
            </a>
          </div>
        </section>

        <section
          aria-labelledby="account-heading"
          className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6"
        >
          <h2
            id="account-heading"
            className="text-sm font-semibold tracking-[0.22em] uppercase"
          >
            Account
          </h2>
          <div className="mt-4">
            <AccountSettings user={user} />
          </div>
        </section>
      </main>
    </div>
  );
}
