"use client";

import { useActionState, useState } from "react";

import {
  changePassword,
  clearAccountData,
  deleteAccount,
  updateProfile,
} from "@/lib/actions/account";
import type { AccountActionState } from "@/lib/actions/types";
import type { User } from "@/lib/db/schema";

const initialState: AccountActionState = { status: "idle" };

const inputClasses =
  "w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-cream placeholder:text-muted/50 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 focus:outline-none";
const labelClasses =
  "mb-1.5 block text-xs font-medium tracking-[0.16em] text-muted uppercase";
const buttonClasses =
  "rounded-md border border-line px-3 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60";
const dangerButtonClasses =
  "rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger transition-colors hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-40";

function StateMessage({ state }: { state: AccountActionState }) {
  if (state.status !== "saved" && state.status !== "error") return null;
  return (
    <p
      className={`text-xs ${
        state.status === "saved" ? "text-success" : "text-danger"
      }`}
    >
      {state.message}
    </p>
  );
}

function ProfileForm({ user }: { user: User }) {
  const [state, action, pending] = useActionState(updateProfile, initialState);

  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="displayName" className={labelClasses}>
            Display name
          </label>
          <input
            id="displayName"
            name="displayName"
            defaultValue={user.displayName ?? user.username}
            maxLength={80}
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="accountEmail" className={labelClasses}>
            Email
          </label>
          <input
            id="accountEmail"
            name="email"
            type="email"
            required
            defaultValue={user.email}
            className={inputClasses}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClasses}>
          {pending ? "Saving…" : "Save profile"}
        </button>
        <StateMessage state={state} />
      </div>
    </form>
  );
}

function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, initialState);

  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="currentPassword" className={labelClasses}>
            Current password
          </label>
          <input
            id="currentPassword"
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="newPassword" className={labelClasses}>
            New password
          </label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="confirmPassword" className={labelClasses}>
            Confirm
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClasses}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClasses}>
          {pending ? "Changing…" : "Change password"}
        </button>
        <StateMessage state={state} />
      </div>
    </form>
  );
}

function DangerForm({
  kind,
}: {
  kind: "clear" | "delete";
}) {
  const actionFn = kind === "clear" ? clearAccountData : deleteAccount;
  const [state, action, pending] = useActionState(actionFn, initialState);
  const [confirmation, setConfirmation] = useState("");
  const ready = confirmation === "DELETE";

  return (
    <form action={action} className="space-y-3">
      <p className="max-w-xl text-xs leading-relaxed text-muted">
        {kind === "clear"
          ? "Removes all albums, entries, tags and vinyl collection data from this account. Settings and integration credentials are kept."
          : "Permanently deletes this account and every album, entry, tag, collection item and setting that belongs to it."}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={`confirmation-${kind}`}
            className={labelClasses}
          >
            Type DELETE to confirm
          </label>
          <input
            id={`confirmation-${kind}`}
            name="confirmation"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            className={`${inputClasses} sm:w-48`}
          />
        </div>
        <button
          type="submit"
          disabled={pending || !ready}
          className={dangerButtonClasses}
        >
          {pending
            ? "Working…"
            : kind === "clear"
              ? "Clear journal data"
              : "Delete account"}
        </button>
      </div>
      <StateMessage state={state} />
    </form>
  );
}

export function AccountSettings({ user }: { user: User }) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">
          Profile
        </h3>
        <div className="mt-3">
          <ProfileForm user={user} />
        </div>
      </div>

      <div className="border-t border-line/70 pt-4">
        <h3 className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">
          Password
        </h3>
        <div className="mt-3">
          <PasswordForm />
        </div>
      </div>

      <div className="border-t border-danger/30 pt-4">
        <h3 className="text-xs font-semibold tracking-[0.16em] text-danger uppercase">
          Danger zone
        </h3>
        <div className="mt-3 space-y-4">
          <DangerForm kind="clear" />
          <div className="border-t border-danger/20 pt-4">
            <DangerForm kind="delete" />
          </div>
        </div>
      </div>
    </div>
  );
}
