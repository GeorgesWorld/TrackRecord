import Link from "next/link";

import { getCurrentUser } from "@/lib/auth/session";

import { SiteMenu } from "./site-menu";

export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    <header className="flex items-center justify-between gap-4 py-6 sm:py-7">
      <Link
        href="/"
        aria-label="TrackRecord home"
        className="shrink-0 rounded-sm focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-ink focus-visible:outline-none"
      >
        <span
          role="img"
          aria-label="TrackRecord"
          className="brand-wordmark aspect-[1200/177] w-[210px] hover:opacity-80 sm:w-[280px]"
        />
      </Link>

      <SiteMenu isAdmin={user?.role === "admin"} />
    </header>
  );
}
