"use client";

import { useState } from "react";

export function CopyInviteLink({
  path,
  compact = false,
}: {
  path: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const url = path.startsWith("http")
      ? path
      : `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fall back to selecting the visible text; clipboard access can be denied.
      setCopied(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={copy}
        className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-ink/60 px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-cream">{path}</code>
      <button
        type="button"
        onClick={copy}
        className="rounded-md border border-line px-2.5 py-1.5 text-xs text-cream transition-colors hover:border-accent/50 hover:text-accent"
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
