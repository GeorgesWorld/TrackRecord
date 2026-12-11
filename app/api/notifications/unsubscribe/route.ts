import { getDb } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import { getAppUrl } from "@/lib/email/config";
import { verifyUnsubscribeToken } from "@/lib/email/token";

export const dynamic = "force-dynamic";

function page(title: string, message: string, status = 200): Response {
  const appUrl = getAppUrl();
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <title>${title} · TrackRecord</title>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
      background: #f6f5ef; color: #242424;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    main { max-width: 420px; background: #fff; border: 1px solid #e6e3d8; border-radius: 16px; padding: 28px; }
    h1 { margin: 0 0 10px; font-size: 22px; }
    p { margin: 0; color: #4a4a45; line-height: 1.6; font-size: 14px; }
    a { display: inline-block; margin-top: 22px; color: #b23a6b; }
  </style>
</head>
<body>
  <main>
    <h1>${title}</h1>
    <p>${message}</p>
    <a href="${appUrl}">Open TrackRecord</a>
  </main>
</body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function unsubscribe(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId")?.trim() ?? "";
  const token = url.searchParams.get("token")?.trim() ?? "";

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return page(
      "Link not valid",
      "This unsubscribe link is invalid. Open Settings in TrackRecord to change your email preferences.",
      400,
    );
  }

  const now = new Date();
  await getDb()
    .insert(appSettings)
    .values({ userId, emailNotifications: "off", updatedAt: now })
    .onConflictDoUpdate({
      target: appSettings.userId,
      set: { emailNotifications: "off", updatedAt: now },
    });

  return page(
    "Email notifications off",
    "You will no longer receive TrackRecord digest emails. You can turn them back on in Settings.",
  );
}

export async function GET(request: Request): Promise<Response> {
  try {
    return await unsubscribe(request);
  } catch (error) {
    console.error("Could not process unsubscribe", error);
    return page(
      "Something went wrong",
      "We could not update your email preferences. Try again from Settings.",
      500,
    );
  }
}

/** Supports the List-Unsubscribe-Post one-click flow. */
export async function POST(request: Request): Promise<Response> {
  return GET(request);
}
