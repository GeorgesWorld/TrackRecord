"use client";

import { useActionState } from "react";

import { login } from "@/lib/actions/auth";
import type { LoginActionState } from "@/lib/actions/types";

const initialState: LoginActionState = { status: "idle" };

export default function LoginForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <div>
        <label
          htmlFor="username"
          className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          Username or email
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          autoFocus
          autoComplete="username"
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      {!pending && state.status === "error" && state.message ? (
        <p
          role="alert"
          aria-live="polite"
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
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
