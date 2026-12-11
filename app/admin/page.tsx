import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";

import { AdminCreateInviteForm } from "@/components/admin-create-invite-form";
import { AdminCreateUserForm } from "@/components/admin-create-user-form";
import { BackupCreateButton } from "@/components/backup-create-button";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { CopyInviteLink } from "@/components/copy-invite-link";
import { SiteHeader } from "@/components/site-header";
import {
  deleteUser,
  revokeInvite,
  updateUserRole,
} from "@/lib/actions/users";
import { retryFailedJobs } from "@/lib/actions/jobs";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { emailLog, invites, jobs, users } from "@/lib/db/schema";
import { listBackups } from "@/lib/backups";
import { isEmailConfigured } from "@/lib/email/config";
import { formatShortDate } from "@/lib/dates";
import { APP_VERSION, GITHUB_REPO_URL } from "@/lib/version";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
};

export default async function AdminPage() {
  const admin = await requireAdmin();
  const db = getDb();

  const [userRows, inviteRows, backups, jobStatusRows, failedJobs, emailCountRow] =
    await Promise.all([
      db
        .select({
          id: users.id,
          username: users.username,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.createdAt)),
      db
        .select()
        .from(invites)
        .where(and(isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
        .orderBy(asc(invites.expiresAt)),
      listBackups(),
      db
        .select({
          status: jobs.status,
          count: sql<number>`count(*)::int`,
        })
        .from(jobs)
        .groupBy(jobs.status),
      db
        .select({
          id: jobs.id,
          type: jobs.type,
          attempts: jobs.attempts,
          maxAttempts: jobs.maxAttempts,
          lastError: jobs.lastError,
          updatedAt: jobs.updatedAt,
        })
        .from(jobs)
        .where(eq(jobs.status, "failed"))
        .orderBy(desc(jobs.updatedAt))
        .limit(5),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(emailLog)
        .where(
          and(
            gt(emailLog.sentAt, sql`now() - interval '7 days'`),
            eq(emailLog.kind, "delivery"),
          ),
        ),
    ]);

  let databaseUp = true;
  try {
    await db.execute(sql`select 1`);
  } catch {
    databaseUp = false;
  }

  const adminCount = userRows.filter((user) => user.role === "admin").length;
  const lastAdmin = adminCount <= 1;
  const backupSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  const jobCounts = new Map(
    jobStatusRows.map((row) => [row.status, row.count]),
  );
  const pendingJobs = jobCounts.get("pending") ?? 0;
  const runningJobs = jobCounts.get("running") ?? 0;
  const failedJobCount = jobCounts.get("failed") ?? 0;
  const emailsConfigured = isEmailConfigured();
  const emailsSent = emailCountRow[0]?.count ?? 0;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-6 sm:px-10">
      <SiteHeader />

      <main className="flex-1 pb-24">
        <Link
          href="/"
          className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline"
        >
          ← Back to your TrackRecord
        </Link>

        <p className="mt-8 text-xs font-medium tracking-[0.22em] text-accent uppercase">
          Administration
        </p>
        <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">
          Admin
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Manage accounts and invitations. Signed in as {admin.username}.
        </p>

        <section className="mt-8 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
                Health
              </h2>
              <p className="mt-2 text-xs text-muted">
                Database and application status.
              </p>
            </div>
            <a
              href={`${GITHUB_REPO_URL}/releases/tag/v${APP_VERSION}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline"
            >
              v{APP_VERSION} ↗
            </a>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-line bg-ink/30 p-3">
              <p className="text-[10px] tracking-[0.14em] text-muted uppercase">
                Database
              </p>
              <p
                className={`mt-1 text-sm ${
                  databaseUp ? "text-success" : "text-danger"
                }`}
              >
                {databaseUp ? "Up" : "Unavailable"}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-ink/30 p-3">
              <p className="text-[10px] tracking-[0.14em] text-muted uppercase">
                Accounts
              </p>
              <p className="mt-1 text-sm text-cream">
                {userRows.length} total · {adminCount} admin
                {adminCount === 1 ? "" : "s"}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-ink/30 p-3">
              <p className="text-[10px] tracking-[0.14em] text-muted uppercase">
                Pending invites
              </p>
              <p className="mt-1 text-sm text-cream">{inviteRows.length}</p>
            </div>
            <div className="rounded-xl border border-line bg-ink/30 p-3">
              <p className="text-[10px] tracking-[0.14em] text-muted uppercase">
                Background jobs
              </p>
              <p className="mt-1 text-sm text-cream">
                {pendingJobs} queued · {runningJobs} running
              </p>
              {failedJobCount > 0 ? (
                <p className="mt-0.5 text-[10px] text-danger">
                  {failedJobCount} failed
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-line bg-ink/30 p-3">
              <p className="text-[10px] tracking-[0.14em] text-muted uppercase">
                Email
              </p>
              <p
                className={`mt-1 text-sm ${
                  emailsConfigured ? "text-success" : "text-muted"
                }`}
              >
                {emailsConfigured ? "Configured" : "Not configured"}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {emailsSent} sent in 7 days
              </p>
            </div>
          </div>

          {failedJobs.length > 0 ? (
            <div className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-danger">
                    {failedJobCount} failed job
                    {failedJobCount === 1 ? "" : "s"}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    Retrying resets the attempt count and puts every failed job
                    back in the queue.
                  </p>
                </div>
                <form action={retryFailedJobs}>
                  <button
                    type="submit"
                    className="rounded-md border border-danger/40 bg-danger/10 px-3 py-1.5 text-xs text-danger transition-colors hover:bg-danger/20"
                  >
                    Retry failed jobs
                  </button>
                </form>
              </div>
              <ul className="mt-3 space-y-1">
                {failedJobs.map((job) => (
                  <li
                    key={job.id}
                    className="break-words text-[11px] text-muted"
                  >
                    <span className="text-cream">{job.type}</span> · attempt{" "}
                    {job.attempts}/{job.maxAttempts}
                    {job.lastError ? ` · ${job.lastError}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
                Backups
              </h2>
              <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
                Daily backups run automatically, with seven daily and four
                weekly copies retained. Manual backups are kept for thirty.
                Restore is a CLI operation documented in docs/backups.md.
              </p>
            </div>
            <BackupCreateButton />
          </div>

          {backups.length > 0 ? (
            <div className="mt-4 divide-y divide-line/50 rounded-xl border border-line bg-ink/30">
              {backups.map((backup) => (
                <div
                  key={backup.name}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-cream">{backup.name}</p>
                    <p className="text-[11px] text-muted">
                      {formatShortDate(backup.createdAt)} ·{" "}
                      {backupSize(backup.size)}
                    </p>
                  </div>
                  <a
                    href={`/api/admin/backups/${encodeURIComponent(backup.name)}`}
                    className="text-xs text-muted underline-offset-4 hover:text-cream hover:underline"
                  >
                    Download
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">No backups yet.</p>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
          <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
            Accounts
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Users only see their own TrackRecord. Promote another account to
            admin to share management access.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-line/70 text-[10px] tracking-[0.14em] text-muted/70 uppercase">
                  <th className="px-2 py-2 font-medium">Account</th>
                  <th className="px-2 py-2 font-medium">Email</th>
                  <th className="px-2 py-2 font-medium">Role</th>
                  <th className="px-2 py-2 font-medium">Created</th>
                  <th className="px-2 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {userRows.map((user) => {
                  const isSelf = user.id === admin.id;
                  const displayName = user.displayName ?? user.username;

                  return (
                    <tr key={user.id} className="align-middle">
                      <td className="px-2 py-3">
                        <p className="font-medium text-cream">{displayName}</p>
                        <p className="text-xs text-muted">@{user.username}</p>
                      </td>
                      <td className="max-w-[14rem] truncate px-2 py-3 text-muted">
                        {user.email}
                      </td>
                      <td className="px-2 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] tracking-[0.12em] uppercase ${
                            user.role === "admin"
                              ? "border-accent/40 bg-accent/10 text-accent"
                              : "border-line text-muted"
                          }`}
                        >
                          {user.role}
                        </span>
                        {isSelf ? (
                          <span className="ml-2 text-[10px] text-muted/60">
                            you
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-3 text-xs text-muted">
                        {formatShortDate(user.createdAt)}
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-3">
                          <form action={updateUserRole}>
                            <input
                              type="hidden"
                              name="userId"
                              value={user.id}
                            />
                            <input
                              type="hidden"
                              name="role"
                              value={user.role === "admin" ? "user" : "admin"}
                            />
                            <button
                              type="submit"
                              disabled={user.role === "admin" && lastAdmin}
                              title={
                                user.role === "admin" && lastAdmin
                                  ? "At least one admin is required"
                                  : undefined
                              }
                              className="text-xs text-muted underline-offset-4 transition-colors hover:text-cream hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {user.role === "admin" ? "Demote" : "Make admin"}
                            </button>
                          </form>

                          {!isSelf ? (
                            <form action={deleteUser}>
                              <input
                                type="hidden"
                                name="userId"
                                value={user.id}
                              />
                              <ConfirmSubmitButton
                                message={`Delete ${user.username} and all of their data?`}
                                disabled={user.role === "admin" && lastAdmin}
                                className="text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Delete
                              </ConfirmSubmitButton>
                            </form>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 border-t border-line/70 pt-4">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">
              Create account
            </h3>
            <AdminCreateUserForm />
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-line bg-surface/50 p-5 sm:p-6">
          <h2 className="text-sm font-semibold tracking-[0.22em] uppercase">
            Invitations
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Invite links are single-use and expire after seven days. Recipients
            choose their own username and password.
          </p>

          <AdminCreateInviteForm />

          {inviteRows.length > 0 ? (
            <div className="mt-5 space-y-2 border-t border-line/70 pt-4">
              {inviteRows.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-ink/30 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-cream">
                      {invite.email ?? "Open invite"} · {invite.role}
                    </p>
                    <p className="text-[11px] text-muted">
                      Expires {formatShortDate(invite.expiresAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <CopyInviteLink
                      path={`/invite/${invite.token}`}
                      compact
                    />
                    <form action={revokeInvite}>
                      <input
                        type="hidden"
                        name="inviteId"
                        value={invite.id}
                      />
                      <ConfirmSubmitButton
                        message="Revoke this invite?"
                        className="text-xs text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
                      >
                        Revoke
                      </ConfirmSubmitButton>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
