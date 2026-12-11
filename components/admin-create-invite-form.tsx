"use client";

import { useActionState } from "react";

import { createInvite } from "@/lib/actions/users";
import type { AdminActionState } from "@/lib/actions/types";
import { CopyInviteLink } from "./copy-invite-link";

const initialState: AdminActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase";

export function AdminCreateInviteForm() {
  const [state, formAction, pending] = useActionState(
    createInvite,
    initialState,
  );

  return (
    <form action={formAction} className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="invite-email" className={labelClasses}>
            Email (optional)
          </label>
          <input
            id="invite-email"
            name="email"
            type="email"
            autoComplete="off"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="invite-role" className={labelClasses}>
            Role
          </label>
          <select id="invite-role" name="role" className={inputClasses}>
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
          {pending ? "Creating…" : "Create invite"}
        </button>
        {state.status === "saved" ? (
          <p className="text-xs text-success">{state.message}</p>
        ) : null}
        {state.status === "error" ? (
          <p className="text-xs text-danger">{state.message}</p>
        ) : null}
      </div>

      {state.inviteLink ? <CopyInviteLink path={state.inviteLink} /> : null}
    </form>
  );
}
