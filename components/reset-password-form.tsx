"use client";

import { useActionState } from "react";

import { resetPassword } from "@/lib/actions/password-reset";
import type { PasswordResetActionState } from "@/lib/actions/types";

const initialState: PasswordResetActionState = { status: "idle" };

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    resetPassword,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />

      <div>
        <label
          htmlFor="new-password"
          className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          New password
        </label>
        <input
          id="new-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoFocus
          autoComplete="new-password"
          className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="confirm-new-password"
          className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          Confirm password
        </label>
        <input
          id="confirm-new-password"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm leading-relaxed text-danger"
        >
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
