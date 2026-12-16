import { getIronSession, nextProxyCookies } from "iron-session";
import { NextResponse, type NextRequest } from "next/server";

import {
  getSessionOptions,
  type SessionData,
} from "@/lib/auth/session-config";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const response = NextResponse.next();

  const session = await getIronSession<SessionData>(
    nextProxyCookies(request, response),
    getSessionOptions(),
  );
  const isSignedIn = Boolean(session.userId);

  if (pathname.startsWith("/api/notifications/unsubscribe")) {
    return response;
  }

  if (
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password/")
  ) {
    return response;
  }

  if (pathname === "/login" || pathname.startsWith("/invite/")) {
    if (isSignedIn) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return response;
  }

  if (isSignedIn) {
    return response;
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  const next = `${pathname}${search}`;
  if (next !== "/") {
    loginUrl.searchParams.set("next", next);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next|brand/|favicon.ico|icon.png|apple-icon.png|api/health|api/notifications/unsubscribe).*)",
  ],
};
