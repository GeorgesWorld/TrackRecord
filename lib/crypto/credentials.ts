import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

import { readTrimmedSecret } from "@/lib/secrets";

const PREFIX = "enc:v1:";
const IV_BYTES = 12;

function encryptionKey(): Buffer {
  const secret = readTrimmedSecret("SESSION_SECRET");
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }

  return createHash("sha256")
    .update(`trackrecord-credentials:${secret}`)
    .digest();
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/** Encrypts a secret for storage. Plaintext is only accepted from migrations. */
export function encryptSecret(value: string | null | undefined): string {
  if (!value) return "";
  if (isEncryptedSecret(value)) return value;

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/**
 * Decrypts a stored secret. Plaintext values are returned for backward
 * compatibility until the encryption migration script has run.
 */
export function decryptSecret(value: string | null | undefined): string {
  if (!value) return "";
  if (!isEncryptedSecret(value)) return value;

  try {
    const payload = value.slice(PREFIX.length).split(".");
    if (payload.length !== 3) return "";

    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(payload[0], "base64url"),
    );
    decipher.setAuthTag(Buffer.from(payload[1], "base64url"));

    return Buffer.concat([
      decipher.update(Buffer.from(payload[2], "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    console.error("Could not decrypt a stored credential", error);
    return "";
  }
}
