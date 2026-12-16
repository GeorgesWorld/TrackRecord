import "server-only";

export type DigestRelease = {
  mbid: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
};

export type DigestEmailInput = {
  username: string;
  releases: DigestRelease[];
  appUrl: string;
  unsubscribeUrl: string;
};

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function albumYear(year: number | null): string {
  return year ? ` · ${year}` : "";
}

function digestSubject(input: DigestEmailInput): string {
  const count = input.releases.length;
  return `${count} new release${count === 1 ? "" : "s"} from artists you love`;
}

function coverCell(
  coverUrl: string | null,
  title: string,
  href: string,
): string {
  if (!coverUrl) return "";
  return `<a href="${escapeHtml(href)}" style="text-decoration:none"><img src="${escapeHtml(
    coverUrl,
  )}" width="56" height="56" alt="${escapeHtml(
    title,
  )} cover" style="display:block;border-radius:6px;object-fit:cover;border:0" /></a>`;
}

export function renderDigestEmail(input: DigestEmailInput): RenderedEmail {
  const subject = digestSubject(input);
  const appUrl = input.appUrl;
  const logoUrl = `${appUrl}/brand/logo-tag-dark.png`;

  const releaseRows = input.releases
    .map((release) => {
      const href = `https://musicbrainz.org/release-group/${release.mbid}`;
      return `<tr>
  <td width="68" valign="top" style="padding:8px 12px 8px 0">${coverCell(
    release.coverUrl,
    release.title,
    href,
  )}</td>
  <td valign="top" style="padding:8px 0;border-bottom:1px solid #e6e3d8">
    <a href="${escapeHtml(href)}" style="color:#242424;font-weight:600;text-decoration:none">${escapeHtml(
      release.title,
    )}</a><br />
    <span style="color:#6b6b66;font-size:13px">${escapeHtml(
      release.artist,
    )}${albumYear(release.year)}</span>
  </td>
</tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /><title>${escapeHtml(
    subject,
  )}</title></head>
<body style="margin:0;padding:0;background:#f6f5ef;color:#242424;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5ef;padding:24px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e6e3d8;border-radius:12px;overflow:hidden">
      <tr>
        <td style="background:#242424;padding:18px 26px">
          <img src="${escapeHtml(
            logoUrl,
          )}" width="230" height="58" alt="TrackRecord" style="display:block;width:230px;max-width:100%;height:auto;border:0" />
        </td>
      </tr>
      <tr><td style="padding:26px 28px 28px">
        <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">Hi ${escapeHtml(
          input.username,
        )},</h1>
        <p style="margin:0;color:#4a4a45;font-size:14px;line-height:1.6">A few artists you rate highly have new music out.</p>
        <h2 style="margin:28px 0 8px;font-size:16px;color:#242424">New releases from artists you love</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${releaseRows}</table>
        <p style="margin:32px 0 0;padding-top:18px;border-top:1px solid #e6e3d8;font-size:12px;line-height:1.6;color:#6b6b66">
          You are receiving this because email notifications are on for your
          TrackRecord account. <a href="${escapeHtml(
            input.unsubscribeUrl,
          )}" style="color:#6b6b66">Unsubscribe</a>.<br />
          <a href="${escapeHtml(
            appUrl,
          )}" style="color:#b23a6b;text-decoration:none">Open TrackRecord</a>
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  const textLines = [
    `Hi ${input.username},`,
    "",
    "A few artists you rate highly have new music out.",
    "",
    "New releases from artists you love",
    "",
  ];

  for (const release of input.releases) {
    textLines.push(
      `- ${release.title} — ${release.artist}${albumYear(release.year)}`,
      `  https://musicbrainz.org/release-group/${release.mbid}`,
    );
  }

  textLines.push(
    "",
    "You are receiving this because email notifications are on for your TrackRecord account.",
    `Unsubscribe: ${input.unsubscribeUrl}`,
    `Open TrackRecord: ${appUrl}`,
  );

  return { subject, text: textLines.join("\n"), html };
}

export function renderPasswordResetEmail(input: {
  username: string;
  resetUrl: string;
  appUrl: string;
  expiresMinutes: number;
}): RenderedEmail {
  const subject = "Reset your TrackRecord password";
  const logoUrl = `${input.appUrl}/brand/logo-tag-dark.png`;
  const text = [
    `Hi ${input.username},`,
    "",
    "We received a request to reset your TrackRecord password.",
    `Open this link to choose a new password (it expires in ${input.expiresMinutes} minutes):`,
    input.resetUrl,
    "",
    "If you did not request this, you can ignore this email and your password will stay the same.",
    `Open TrackRecord: ${input.appUrl}`,
  ].join("\n");

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /><title>${escapeHtml(
    subject,
  )}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f5ef;color:#242424;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e6e3d8;border-radius:12px;overflow:hidden">
        <tr>
          <td style="background:#242424;padding:18px 26px">
            <img src="${escapeHtml(
              logoUrl,
            )}" width="230" height="58" alt="TrackRecord" style="display:block;width:230px;max-width:100%;height:auto;border:0" />
          </td>
        </tr>
        <tr><td style="padding:26px 28px 28px">
          <h1 style="margin:0 0 12px;font-size:22px">Reset your password</h1>
          <p style="margin:0;color:#4a4a45;font-size:14px;line-height:1.6">Hi ${escapeHtml(
            input.username,
          )}, we received a request to reset your TrackRecord password. This link expires in ${input.expiresMinutes} minutes.</p>
          <p style="margin:24px 0 0">
            <a href="${escapeHtml(
              input.resetUrl,
            )}" style="display:inline-block;background:#b23a6b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:10px">Choose a new password</a>
          </p>
          <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b6b66">If the button does not work, copy this link into your browser:<br /><a href="${escapeHtml(
            input.resetUrl,
          )}" style="color:#b23a6b;word-break:break-all">${escapeHtml(
            input.resetUrl,
          )}</a></p>
          <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid #e6e3d8;font-size:12px;line-height:1.6;color:#6b6b66">If you did not request this, you can ignore this email and your password will stay the same.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export function renderTestEmail(input: {
  username: string;
  appUrl: string;
  unsubscribeUrl: string;
}): RenderedEmail {
  const subject = "TrackRecord test email";
  const logoUrl = `${input.appUrl}/brand/logo-tag-dark.png`;
  const text = [
    `Hi ${input.username},`,
    "",
    "This is a test email from your TrackRecord installation.",
    "If you can read this, SMTP delivery is working.",
    "",
    `Open TrackRecord: ${input.appUrl}`,
    `Manage notifications: ${input.appUrl}/settings`,
    `Unsubscribe: ${input.unsubscribeUrl}`,
  ].join("\n");

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f5ef;color:#242424;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e6e3d8;border-radius:12px;overflow:hidden">
        <tr>
          <td style="background:#242424;padding:18px 26px">
            <img src="${escapeHtml(
              logoUrl,
            )}" width="230" height="58" alt="TrackRecord" style="display:block;width:230px;max-width:100%;height:auto;border:0" />
          </td>
        </tr>
        <tr><td style="padding:26px 28px 28px">
          <h1 style="margin:0 0 12px;font-size:22px">Test email</h1>
          <p style="margin:0;color:#4a4a45;font-size:14px;line-height:1.6">Hi ${escapeHtml(
            input.username,
          )}, this is a test email from your TrackRecord installation. If you can read this, SMTP delivery is working.</p>
          <p style="margin:24px 0 0;font-size:14px"><a href="${escapeHtml(
            input.appUrl,
          )}/settings" style="color:#b23a6b">Manage notifications</a></p>
          <p style="margin:24px 0 0;font-size:12px;color:#6b6b66">Sent by <a href="${escapeHtml(
            input.appUrl,
          )}" style="color:#6b6b66">TrackRecord</a>. <a href="${escapeHtml(
            input.unsubscribeUrl,
          )}" style="color:#6b6b66">Unsubscribe</a>.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
