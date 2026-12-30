import { MusicBrainzError } from "./client";

const KIND_ORDER = [
  "rate_limit",
  "unavailable",
  "timeout",
  "network",
  "http",
  "aborted",
] as const;

export function pickMusicBrainzError(
  errors: unknown[],
): MusicBrainzError | null {
  const typed = errors.filter(
    (error): error is MusicBrainzError => error instanceof MusicBrainzError,
  );
  typed.sort(
    (left, right) =>
      KIND_ORDER.indexOf(left.kind) - KIND_ORDER.indexOf(right.kind),
  );
  return typed[0] ?? null;
}

export function musicBrainzErrorResponse(
  error: unknown,
  fallback: string,
): Response {
  if (error instanceof MusicBrainzError) {
    if (error.kind === "aborted") {
      return Response.json({ error: "Request cancelled" }, { status: 499 });
    }

    if (error.kind === "rate_limit") {
      const retryAfterSeconds =
        error.retryAfterMs !== undefined
          ? Math.max(1, Math.ceil(error.retryAfterMs / 1000))
          : undefined;
      const suffix = retryAfterSeconds
        ? ` Try again in ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}.`
        : " Try again shortly.";
      return Response.json(
        {
          error: `MusicBrainz is rate-limiting requests.${suffix}`,
          code: error.kind,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: retryAfterSeconds
            ? { "Retry-After": String(retryAfterSeconds) }
            : undefined,
        },
      );
    }

    if (error.kind === "unavailable") {
      return Response.json(
        {
          error: "MusicBrainz is temporarily unavailable. Try again shortly.",
          code: error.kind,
        },
        { status: 503 },
      );
    }

    if (error.kind === "timeout") {
      return Response.json(
        {
          error: "MusicBrainz did not respond in time. Try again in a moment.",
          code: error.kind,
        },
        { status: 504 },
      );
    }

    if (error.kind === "network") {
      return Response.json(
        {
          error: "Could not reach MusicBrainz. Check your connection and try again.",
          code: error.kind,
        },
        { status: 502 },
      );
    }
  }

  return Response.json({ error: fallback }, { status: 502 });
}
