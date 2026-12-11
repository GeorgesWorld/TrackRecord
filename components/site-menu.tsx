"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { logout } from "@/lib/actions/auth";

import { ThemeToggle } from "./theme-toggle";

const primaryLinks = [
  { href: "/", label: "My TrackRecord" },
  { href: "/search", label: "Track a Record" },
  { href: "/settings", label: "Settings" },
] as const;

const itemClasses =
  "block rounded-lg px-3 py-2 text-sm text-cream transition-colors hover:bg-surface-raised hover:text-accent focus-visible:bg-surface-raised focus-visible:text-accent focus-visible:outline-none";

export function SiteMenu({ isAdmin = false }: { isAdmin?: boolean }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="grid size-10 place-items-center rounded-full border border-line bg-surface/60 text-cream transition-colors hover:border-accent/50 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink focus-visible:outline-none"
      >
        <span className="relative block h-3 w-4" aria-hidden>
          <span
            className={`absolute inset-x-0 top-0 h-0.5 rounded-full bg-current transition-transform duration-200 ${
              open ? "translate-y-[5px] rotate-45" : ""
            }`}
          />
          <span
            className={`absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-current transition-opacity duration-200 ${
              open ? "opacity-0" : ""
            }`}
          />
          <span
            className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-current transition-transform duration-200 ${
              open ? "-translate-y-[5px] -rotate-45" : ""
            }`}
          />
        </span>
      </button>

      {open ? (
        <div
          id="site-menu"
          className="menu-panel absolute top-full right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-2xl shadow-black/30"
        >
          <nav aria-label="Main">
            <ul>
              {primaryLinks.slice(0, 1).map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={itemClasses}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <span
                  aria-disabled="true"
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-muted/60"
                >
                  Record Wall
                  <span className="rounded-full border border-line px-2 py-0.5 text-[10px] tracking-[0.12em] uppercase">
                    Soon
                  </span>
                </span>
              </li>
              {primaryLinks.slice(1).map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={itemClasses}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              {isAdmin ? (
                <li>
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className={itemClasses}
                  >
                    Admin
                  </Link>
                </li>
              ) : null}
            </ul>
          </nav>

          <div className="mt-2 flex items-center justify-between gap-3 border-t border-line px-1 pt-3 pb-1">
            <span className="pl-2 text-[10px] font-medium tracking-[0.16em] text-muted uppercase">
              Theme
            </span>
            <ThemeToggle />
          </div>

          <form action={logout} className="mt-1 border-t border-line pt-2">
            <button
              type="submit"
              className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-raised hover:text-cream focus-visible:bg-surface-raised focus-visible:outline-none"
            >
              Log out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
