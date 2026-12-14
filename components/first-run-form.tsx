"use client";

import { useActionState } from "react";

import { createFirstAdmin } from "@/lib/actions/setup";
import type { SetupActionState } from "@/lib/actions/types";

const initialState: SetupActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export function FirstRunForm() {
  const [state, formAction, pending] = useActionState(
    createFirstAdmin,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <label htmlFor="setup-username" className={labelClasses}>
          Username
        </label>
        <input
          id="setup-username"
          name="username"
          required
          autoFocus
          autoComplete="username"
          spellCheck={false}
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="setup-display-name" className={labelClasses}>
          Display name (optional)
        </label>
        <input
          id="setup-display-name"
          name="displayName"
          autoComplete="name"
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="setup-email" className={labelClasses}>
          Email
        </label>
        <input
          id="setup-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="setup-password" className={labelClasses}>
          Password
        </label>
        <input
          id="setup-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="setup-confirm-password" className={labelClasses}>
          Confirm password
        </label>
        <input
          id="setup-confirm-password"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={inputClasses}
        />
      </div>

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm leading-relaxed text-danger"
        >
          {state.message}
        </p>
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted/80">
        This first account is the administrator. You can create more accounts
        and invitations from Admin later.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Creating account…" : "Create admin account"}
      </button>
    </form>
  );
}
