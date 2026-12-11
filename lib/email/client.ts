import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

import { getEmailConfig, type EmailConfig } from "@/lib/email/config";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
};

let cachedTransport: Transporter | undefined;
let cachedKey: string | undefined;

function transportFor(config: EmailConfig): Transporter {
  const key = `${config.host}:${config.port}:${config.user ?? ""}`;
  if (cachedTransport && cachedKey === key) return cachedTransport;

  cachedTransport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.user && config.password
        ? { user: config.user, pass: config.password }
        : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  cachedKey = key;
  return cachedTransport;
}

/**
 * Sends one message through the configured SMTP relay. Failures throw so the
 * job queue can retry them; secrets are never included in error messages.
 */
export async function sendEmail(email: OutgoingEmail): Promise<void> {
  const config = getEmailConfig();
  if (!config) {
    throw new Error("Email delivery is not configured.");
  }

  await transportFor(config).sendMail({
    from: config.from,
    to: email.to,
    subject: email.subject,
    text: email.text,
    html: email.html,
    replyTo: config.replyTo ?? undefined,
    headers: email.headers,
  });
}
