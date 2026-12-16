"use client";

import Link from "next/link";
import { useActionState } from "react";

import { requestPasswordReset } from "@/lib/actions/password-reset";
import type { PasswordResetActionState } from "@/lib/actions/types";

const initialState: PasswordResetActionState = { status: "idle" };

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordReset,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <label
          htmlFor="reset-email"
          className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          Email
        </label>
        <input
          id="reset-email"
          name="email"
          type="email"
          required
          autoFocus
          autoComplete="email"
          className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      {state.status === "sent" ? (
        <p
          role="status"
          className="rounded-lg border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm leading-relaxed text-success"
        >
          {state.message}
        </p>
      ) : null}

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
        {pending ? "Sending…" : "Send reset link"}
      </button>

      <p className="text-center text-xs text-muted">
        <Link
          href="/login"
          className="underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
