import "server-only";

import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";

/**
 * Password hashes are stored as `scrypt:<salt hex>:<hash hex>`.
 *
 * A colon separator is used instead of `$` because `.env` files and Docker
 * Compose treat `$name` as variable interpolation. `$`-separated hashes are
 * still accepted when read from an existing database.
 *
 * Keep these parameters in sync with `scripts/auth-hash.mjs`.
 */
const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key as Buffer);
      },
    );
  });
}

export function isPasswordHash(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const parts = value.split(/[:$]/);
  return (
    parts.length === 3 &&
    parts[0] === "scrypt" &&
    /^[0-9a-f]+$/.test(parts[1]) &&
    /^[0-9a-f]+$/.test(parts[2])
  );
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) {
    throw new Error("Password cannot be empty");
  }

  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt);
  return `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split(/[:$]/);
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[1], "hex");
    expected = Buffer.from(parts[2], "hex");
  } catch {
    return false;
  }

  if (salt.length !== SALT_BYTES || expected.length !== KEY_LENGTH) {
    return false;
  }

  try {
    const actual = await derive(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
