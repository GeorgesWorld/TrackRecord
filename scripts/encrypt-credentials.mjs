import "dotenv/config";

import { createCipheriv, createHash, randomBytes } from "node:crypto";
import postgres from "postgres";

const PREFIX = "enc:v1:";
const IV_BYTES = 12;

function key() {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }
  return createHash("sha256")
    .update(`trackrecord-credentials:${secret}`)
    .digest();
}

function encrypt(value) {
  if (!value || value.startsWith(PREFIX)) return value;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return `${PREFIX}${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const sql = postgres(databaseUrl, { max: 1 });

try {
  const rows = await sql`
    select user_id, listenbrainz_token, lidarr_api_key, subsonic_password
    from app_settings
  `;

  let changed = 0;
  for (const row of rows) {
    const listenbrainzToken = encrypt(row.listenbrainz_token);
    const lidarrApiKey = encrypt(row.lidarr_api_key);
    const subsonicPassword = encrypt(row.subsonic_password);

    if (
      listenbrainzToken === row.listenbrainz_token &&
      lidarrApiKey === row.lidarr_api_key &&
      subsonicPassword === row.subsonic_password
    ) {
      continue;
    }

    await sql`
      update app_settings
      set listenbrainz_token = ${listenbrainzToken},
          lidarr_api_key = ${lidarrApiKey},
          subsonic_password = ${subsonicPassword},
          updated_at = now()
      where user_id = ${row.user_id}
    `;
    changed += 1;
  }

  console.log(`Encrypted credentials for ${changed} settings row(s).`);
} finally {
  await sql.end();
}
