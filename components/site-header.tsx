import Link from "next/link";
import type { ReactNode } from "react";

import { logout } from "@/lib/actions/auth";

import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 py-6 sm:py-7">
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

      <div className="flex items-center gap-3 sm:gap-5">
        <nav className="flex flex-wrap items-center gap-4 text-xs sm:gap-5">
          {children}
        </nav>
        <ThemeToggle />
        <form action={logout}>
          <button
            type="submit"
            className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
          >
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}
