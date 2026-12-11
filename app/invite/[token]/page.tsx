import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, gt, isNull } from "drizzle-orm";

import { InviteAcceptForm } from "@/components/invite-accept-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { getDb } from "@/lib/db/client";
import { invites } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Join TrackRecord",
};

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;

  const [invite] = await getDb()
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.token, token),
        isNull(invites.usedAt),
        gt(invites.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col bg-ink px-6 sm:px-10">
      <div className="absolute top-6 right-6 sm:top-7 sm:right-10">
        <ThemeToggle />
      </div>

      <main className="flex flex-1 items-center justify-center py-20">
        <div className="w-full max-w-sm">
          <div
            role="img"
            aria-label="TrackRecord — Your music journal"
            className="login-logo mx-auto aspect-[1997/507] w-full max-w-[350px]"
          />

          <div className="mt-10 rounded-2xl border border-line bg-surface/70 p-6 shadow-2xl shadow-black/10 sm:p-7">
            {invite ? (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Join TrackRecord
                </h1>
                <p className="mt-1.5 mb-6 text-sm leading-relaxed text-muted">
                  Choose your account details. The invite is single-use and
                  expires after seven days.
                </p>
                <InviteAcceptForm
                  token={invite.token}
                  email={invite.email}
                  role={invite.role}
                />
              </>
            ) : (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Invite unavailable
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  This invite is invalid, already used, or has expired. Ask an
                  admin for a new one.
                </p>
                <Link
                  href="/login"
                  className="mt-6 inline-block rounded-md border border-line px-4 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
                >
                  Go to sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
