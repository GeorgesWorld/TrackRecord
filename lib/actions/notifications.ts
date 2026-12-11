"use server";

import { revalidatePath } from "next/cache";

import type { SettingsActionState } from "@/lib/actions/types";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/client";
import { getAppUrl, isEmailConfigured } from "@/lib/email/config";
import { renderTestEmail } from "@/lib/email/templates";
import { createUnsubscribeToken } from "@/lib/email/token";
import { isEmailFrequency } from "@/lib/settings";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveNotificationSettings(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const frequency = field(formData, "emailNotifications");

  if (!isEmailFrequency(frequency)) {
    return { status: "error", message: "Choose a valid email frequency." };
  }

  const values = {
    emailNotifications: frequency,
    emailNewReleases: formData.get("emailNewReleases") === "on",
    emailRatingPrompts: formData.get("emailRatingPrompts") === "on",
    updatedAt: new Date(),
  };

  await getDb()
    .insert(appSettings)
    .values({ userId: user.id, ...values })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: values,
    });

  revalidatePath("/settings");

  return {
    status: "saved",
    message:
      frequency === "off"
        ? "Email notifications turned off."
        : "Email notification settings saved.",
  };
}

export async function sendTestEmail(): Promise<SettingsActionState> {
  const user = await requireUser();

  if (!isEmailConfigured()) {
    return {
      status: "error",
      message:
        "Email delivery is not configured. Ask the administrator to set SMTP_HOST and SMTP_FROM.",
    };
  }

  try {
    const email = renderTestEmail({
      username: user.displayName ?? user.username,
      appUrl: getAppUrl(),
      unsubscribeUrl: `${getAppUrl()}/api/notifications/unsubscribe?userId=${encodeURIComponent(
        user.id,
      )}&token=${encodeURIComponent(createUnsubscribeToken(user.id))}`,
    });

    await sendEmail({
      to: user.email,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });

    return {
      status: "saved",
      message: `Test email sent to ${user.email}.`,
    };
  } catch (error) {
    console.error("Could not send test email", error);
    return {
      status: "error",
      message:
        "Could not send the test email. Check the SMTP settings and server logs.",
    };
  }
}
