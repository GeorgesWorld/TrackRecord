"use client";

import { useActionState } from "react";

import { acceptInvite } from "@/lib/actions/users";
import type { AdminActionState } from "@/lib/actions/types";

const initialState: AdminActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-xl border border-line bg-ink px-4 py-3 text-base text-cream placeholder:text-muted/60 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-2 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export function InviteAcceptForm({
  token,
  email,
  role,
}: {
  token: string;
  email: string | null;
  role: string;
}) {
  const [state, formAction, pending] = useActionState(
    acceptInvite,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="role" value={role} />

      <div>
        <label htmlFor="invite-username" className={labelClasses}>
          Username
        </label>
        <input
          id="invite-username"
          name="username"
          required
          autoFocus
          autoComplete="username"
          spellCheck={false}
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="invite-display-name" className={labelClasses}>
          Display name
        </label>
        <input
          id="invite-display-name"
          name="displayName"
          autoComplete="name"
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="invite-email" className={labelClasses}>
          Email
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          required
          defaultValue={email ?? ""}
          readOnly={Boolean(email)}
          autoComplete="email"
          className={`${inputClasses} ${email ? "opacity-70" : ""}`}
        />
      </div>

      <div>
        <label htmlFor="invite-password" className={labelClasses}>
          Password
        </label>
        <input
          id="invite-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={inputClasses}
        />
      </div>

      {state.status === "error" ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-accent/90 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Creating account…" : "Join TrackRecord"}
      </button>
    </form>
  );
}
