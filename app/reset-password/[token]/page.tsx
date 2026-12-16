import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, gt, isNull } from "drizzle-orm";

import { ResetPasswordForm } from "@/components/reset-password-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { hashPasswordResetToken } from "@/lib/auth/password-reset";
import { getDb } from "@/lib/db/client";
import { passwordResetTokens } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset password",
};

type ResetPageProps = {
  params: Promise<{ token: string }>;
};

export default async function ResetPasswordPage({ params }: ResetPageProps) {
  const { token } = await params;
  const tokenHash = hashPasswordResetToken(token);

  const [row] = await getDb()
    .select({ id: passwordResetTokens.id })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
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
            {row ? (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Choose a new password
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Enter and confirm your new password. The link works once.
                </p>
                <ResetPasswordForm token={token} />
              </>
            ) : (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Reset link invalid
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  This password reset link is invalid, already used, or has
                  expired.
                </p>
                <Link
                  href="/forgot-password"
                  className="mt-6 inline-block rounded-md border border-line px-4 py-2 text-sm text-cream transition-colors hover:border-accent/50 hover:text-accent"
                >
                  Request a new link
                </Link>
              </>
            )}
          </div>

          <p className="mt-7 text-center text-xs text-muted">
            <Link
              href="/login"
              className="underline-offset-4 transition-colors hover:text-cream hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
