import "server-only";

export const LISTENBRAINZ_BASE = "https://api.listenbrainz.org/1";
export const LISTENBRAINZ_USER_AGENT =
  "TrackRecord/1.0 (https://github.com/GeorgesWorld/TrackRecord)";

export function listenBrainzHeaders(token: string): HeadersInit {
  return {
    "User-Agent": LISTENBRAINZ_USER_AGENT,
    Accept: "application/json",
    ...(token ? { Authorization: `Token ${token}` } : {}),
  };
}

export function listenBrainzListensUrl(
  username: string,
  count: number,
): string {
  return `${LISTENBRAINZ_BASE}/user/${encodeURIComponent(username)}/listens?count=${count}`;
}

export type ListenBrainzTestResult =
  | { status: "ok" }
  | { status: "error"; message: string };

/**
 * Checks the username (and token, when supplied) against ListenBrainz before
 * credentials are stored. Public profiles work without a token; private ones
 * need one.
 */
export async function testListenBrainzConnection(
  username: string,
  token: string,
): Promise<ListenBrainzTestResult> {
  try {
    if (token) {
      const validation = await fetch(`${LISTENBRAINZ_BASE}/validate-token`, {
        headers: listenBrainzHeaders(token),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      if (!validation.ok) {
        return {
          status: "error",
          message: "That ListenBrainz token is not valid.",
        };
      }

      const data = (await validation.json()) as {
        valid?: boolean;
        user_name?: string;
      };
      if (data.valid === false) {
        return {
          status: "error",
          message: "That ListenBrainz token is not valid.",
        };
      }
      if (
        data.user_name &&
        data.user_name.toLowerCase() !== username.toLowerCase()
      ) {
        return {
          status: "error",
          message: `That token belongs to ${data.user_name}, not ${username}.`,
        };
      }
    }

    const response = await fetch(listenBrainzListensUrl(username, 1), {
      headers: listenBrainzHeaders(token),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status === 404) {
      return {
        status: "error",
        message: "ListenBrainz could not find that username.",
      };
    }
    if (!response.ok) {
      return {
        status: "error",
        message: `ListenBrainz returned ${response.status}.`,
      };
    }

    return { status: "ok" };
  } catch (error) {
    console.error("Failed to test ListenBrainz", error);
    return {
      status: "error",
      message: "Could not reach ListenBrainz. Check the username and try again.",
    };
  }
}
