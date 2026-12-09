import { lookupAlbumOnSubsonic } from "@/lib/integrations/subsonic";
import type { Settings } from "@/lib/settings";

export async function SubsonicStatus({
  settings,
  title,
  artist,
}: {
  settings: Settings;
  title: string;
  artist: string;
}) {
  const result = await lookupAlbumOnSubsonic(settings, { title, artist });

  if (result.status === "not-configured") return null;

  if (result.status === "found") {
    return (
      <a
        href={result.url}
        target="_blank"
        rel="noreferrer"
        title={`${result.name}${result.artist ? ` — ${result.artist}` : ""}${
          result.year ? ` (${result.year})` : ""
        }`}
        className="text-xs text-success underline-offset-4 transition-colors hover:text-cream hover:underline"
      >
        In your music server ↗
      </a>
    );
  }

  if (result.status === "error") {
    return (
      <span
        title={result.message}
        className="text-xs text-muted/70 underline-offset-4 decoration-dotted hover:underline"
      >
        Music server unavailable
      </span>
    );
  }

  return (
    <span className="text-xs text-muted/70">Not in your music server</span>
  );
}
