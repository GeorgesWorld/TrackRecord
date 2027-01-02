import "server-only";

import { readSecret } from "@/lib/secrets";

export type EmailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  password: string | null;
  from: string;
  replyTo: string | null;
};

function parsePort(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65_535) return 587;
  return parsed;
}

function parseSecure(value: string | undefined, port: number): boolean {
  if (value === undefined || value.trim() === "") return port === 465;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

/** SMTP is optional; without it every email feature degrades to a no-op. */
export function getEmailConfig(): EmailConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  if (!host || !from) return null;

  const port = parsePort(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim() || null;
  const password = readSecret("SMTP_PASSWORD") ?? null;
  const replyTo = process.env.SMTP_REPLY_TO?.trim() || null;

  return {
    host,
    port,
    secure: parseSecure(process.env.SMTP_SECURE, port),
    user,
    password,
    from,
    replyTo,
  };
}

export function isEmailConfigured(): boolean {
  return getEmailConfig() !== null;
}

/** Public base URL used in email links. */
export function getAppUrl(): string {
  const configured =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000";
  return configured.replace(/\/+$/, "");
}
