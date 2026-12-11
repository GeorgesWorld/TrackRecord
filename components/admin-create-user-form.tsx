"use client";

import { useActionState } from "react";

import { createUser } from "@/lib/actions/users";
import type { AdminActionState } from "@/lib/actions/types";

const initialState: AdminActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export function AdminCreateUserForm() {
  const [state, formAction, pending] = useActionState(
    createUser,
    initialState,
  );

  return (
    <form action={formAction} className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="new-username" className={labelClasses}>
            Username
          </label>
          <input
            id="new-username"
            name="username"
            required
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="new-display-name" className={labelClasses}>
            Display name
          </label>
          <input
            id="new-display-name"
            name="displayName"
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="new-email" className={labelClasses}>
            Email
          </label>
          <input
            id="new-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="new-password" className={labelClasses}>
            Temporary password
          </label>
          <input
            id="new-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="new-role" className={labelClasses}>
            Role
          </label>
          <select id="new-role" name="role" className={inputClasses}>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create account"}
        </button>
        {state.status === "saved" ? (
          <p className="text-xs text-success">{state.message}</p>
        ) : null}
        {state.status === "error" ? (
          <p className="text-xs text-danger">{state.message}</p>
        ) : null}
      </div>
    </form>
  );
}
