#!/usr/bin/env node

/**
 * Generates an `APP_PASSWORD_HASH` value for .env.
 *
 * Usage:
 *   npm run auth:hash -- "your password"
 *   printf '%s' 'your password' | npm run auth:hash
 *
 * Parameters must match `lib/auth/password.ts`.
 */
import { randomBytes, scryptSync } from "node:crypto";

const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}

async function main() {
  let password = process.argv[2];

  if (password === undefined) {
    if (process.stdin.isTTY) {
      console.error("Usage: npm run auth:hash -- \"your password\"");
      console.error("Or pipe the password on stdin.");
      process.exitCode = 1;
      return;
    }
    password = await readStdin();
  }

  if (!password) {
    console.error("The password cannot be empty.");
    process.exitCode = 1;
    return;
  }

  const salt = randomBytes(SALT_BYTES);
  const key = scryptSync(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });

  // A colon separator avoids `$` interpolation in `.env` and Docker Compose.
  const hash = `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
  console.log(hash);
  console.error("Paste this into APP_PASSWORD_HASH in .env.");
}

await main();
