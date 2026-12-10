import Link from "next/link";

import { DiscoveryRefresher } from "@/components/discovery-refresher";
import { SuggestionRow } from "@/components/suggestion-row";
import type { Discovery, DiscoveryAlbum } from "@/lib/discovery";

function DiscoveryList({
  albums,
  emptyMessage,
}: {
  albums: DiscoveryAlbum[];
  emptyMessage: string;
}) {
  if (albums.length === 0) {
    return <p className="mt-3 text-sm text-muted">{emptyMessage}</p>;
  }

  return (
    <ul className="mt-4 space-y-2">
      {albums.map((album) => (
        <SuggestionRow key={album.mbid} album={album} />
      ))}
    </ul>
  );
}

export function DiscoveryPanel({
  discovery,
  listenbrainzConfigured,
  minListens,
  refreshing,
}: {
  discovery: Discovery;
  listenbrainzConfigured: boolean;
  minListens: number;
  refreshing: boolean;
}) {
  const loading =
    refreshing &&
    discovery.recommendations.length === 0 &&
    discovery.releases.length === 0;
  const hasContent =
    loading ||
    discovery.recommendations.length > 0 ||
    discovery.releases.length > 0 ||
    discovery.notices.length > 0;

  const listenbrainzFailed = discovery.notices.some((notice) =>
    notice.startsWith("ListenBrainz"),
  );

  if (!hasContent && !listenbrainzConfigured) return null;

  return (
    <section aria-labelledby="discovery-heading" className="mt-8 space-y-5">
      <DiscoveryRefresher refreshing={refreshing} />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="discovery-heading"
          className="text-sm font-semibold tracking-[0.22em] uppercase"
        >
          Suggestions
          {refreshing && !loading ? (
            <span className="ml-2 text-[11px] font-normal tracking-normal text-muted normal-case">
              updating…
            </span>
          ) : null}
        </h2>
        <Link
          href="/settings"
          className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          Connect services in Settings
        </Link>
      </div>

      {discovery.notices.map((notice) => (
        <p
          key={notice}
          className="rounded-lg border border-line bg-surface/50 px-3 py-2 text-xs leading-relaxed text-muted"
        >
          {notice}
        </p>
      ))}

      {loading ? (
        <p className="rounded-xl border border-line bg-surface/40 px-3 py-4 text-xs leading-relaxed text-muted">
          Gathering suggestions from your services. This happens in the
          background, so the page stays quick — they will appear here shortly.
        </p>
      ) : null}

      {!loading &&
      ((listenbrainzConfigured && !listenbrainzFailed) ||
        discovery.recommendations.length > 0) ? (
        <div className="rounded-2xl border border-line bg-surface/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-medium tracking-[0.16em] text-accent uppercase">
              Recommendations from your scrobbles
            </h3>
            <span className="text-[11px] text-muted">
              Albums with {minListens}+ scrobble{minListens === 1 ? "" : "s"}{" "}
              that are not tracked yet
            </span>
          </div>
          <DiscoveryList
            albums={discovery.recommendations}
            emptyMessage={
              listenbrainzConfigured
                ? "No new albums from your recent listening. Play something new and check back."
                : "Add your ListenBrainz username in Settings to see recommendations."
            }
          />
        </div>
      ) : null}

      {discovery.releases.length > 0 ? (
        <div className="rounded-2xl border border-line bg-surface/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-medium tracking-[0.16em] text-accent uppercase">
              New releases
            </h3>
            <span className="text-[11px] text-muted">
              From artists you rate highly
            </span>
          </div>
          <DiscoveryList
            albums={discovery.releases}
            emptyMessage="No new releases from your favourite artists right now."
          />
        </div>
      ) : null}
    </section>
  );
}
