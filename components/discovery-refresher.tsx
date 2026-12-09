"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const POLL_INTERVAL_MS = 4_000;
const MAX_POLL_MS = 45_000;

/**
 * Refreshes the route while a background discovery refresh is running, so
 * suggestions appear without the page reload. Stops polling when the refresh
 * finishes and gives up after a short while, leaving the last snapshot on
 * screen.
 */
export function DiscoveryRefresher({ refreshing }: { refreshing: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!refreshing) return;

    const interval = setInterval(() => {
      router.refresh();
    }, POLL_INTERVAL_MS);
    const stop = setTimeout(() => clearInterval(interval), MAX_POLL_MS);

    return () => {
      clearInterval(interval);
      clearTimeout(stop);
    };
  }, [refreshing, router]);

  return null;
}
