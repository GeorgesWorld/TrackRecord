import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FirstRunForm } from "@/components/first-run-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { safeNextPath } from "@/lib/auth/next-path";
import { getSession } from "@/lib/auth/session";
import { hasUsers } from "@/lib/users";

import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await getSession();
  if (session.userId) redirect("/");

  const params = await searchParams;
  const next = safeNextPath(params.next);
  const setupRequired = !(await hasUsers());
  const passwordReset = params.reset === "1";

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
            {setupRequired ? (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Welcome to TrackRecord
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Create the administrator account for this installation.
                </p>
                <FirstRunForm />
              </>
            ) : (
              <>
                <h1 className="font-display text-2xl tracking-tight">
                  Welcome back
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Enter your username and password to open your journal.
                </p>
                {passwordReset ? (
                  <p
                    role="status"
                    className="mt-4 rounded-lg border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm leading-relaxed text-success"
                  >
                    Password updated. Sign in with your new password.
                  </p>
                ) : null}
                <LoginForm next={next === "/" ? undefined : next} />
                <p className="mt-4 text-center text-xs text-muted">
                  <Link
                    href="/forgot-password"
                    className="underline-offset-4 transition-colors hover:text-cream hover:underline"
                  >
                    Forgot password?
                  </Link>
                </p>
              </>
            )}
          </div>

          <p className="mt-7 text-center text-xs text-muted">
            TrackRecord · self-hosted, multi-user, no trackers.
          </p>
        </div>
      </main>
    </div>
  );
}
