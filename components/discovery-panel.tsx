import Link from "next/link";

import { AlbumCover } from "@/components/album-cover";
import { DiscoveryRefresher } from "@/components/discovery-refresher";
import { LogAlbumButton } from "@/components/log-album-button";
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
        <li
          key={album.mbid}
          className="flex items-center gap-4 rounded-xl border border-line bg-surface/60 p-3 transition-colors hover:border-line/80 hover:bg-surface-raised/60"
        >
          <AlbumCover
            src={album.coverUrl}
            alt={`${album.title} cover`}
            title={album.title}
            className="size-14 shrink-0 rounded-lg border border-line/60"
          />

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-cream">
              {album.title}
            </p>
            <p className="truncate text-sm text-muted">
              {album.artist || "Unknown artist"}
            </p>
            <p className="mt-0.5 text-xs text-muted/80">
              {[album.year ?? "Year unknown", album.reason]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <LogAlbumButton mbid={album.mbid} />
        </li>
      ))}
    </ul>
  );
}

export function DiscoveryPanel({
  discovery,
  listenbrainzConfigured,
  refreshing,
}: {
  discovery: Discovery;
  listenbrainzConfigured: boolean;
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
              From your listening
            </h3>
            <span className="text-[11px] text-muted">
              Albums with three or more scrobbles that are not tracked yet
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
