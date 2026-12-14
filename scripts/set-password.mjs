#!/usr/bin/env node
import { randomBytes, scrypt as scryptCallback } from "node:crypto";

import postgres from "postgres";

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env is optional, especially inside the container.
}

const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

function derive(password, salt) {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

async function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt);
  return `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
}

function promptHidden(question) {
  if (!process.stdin.isTTY) {
    const chunks = [];
    return new Promise((resolve) => {
      process.stdin.on("data", (chunk) => chunks.push(chunk));
      process.stdin.on("end", () =>
        resolve(Buffer.concat(chunks).toString("utf8").trim()),
      );
      process.stdin.resume();
    });
  }

  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    let value = "";

    stdout.write(question);
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
    };

    const onData = (character) => {
      if (character === "\r" || character === "\n") {
        cleanup();
        stdout.write("\n");
        resolve(value);
      } else if (character === "\u0003") {
        cleanup();
        stdout.write("\n");
        reject(new Error("Cancelled."));
      } else if (character === "\u007f" || character === "\b") {
        if (value.length > 0) {
          value = value.slice(0, -1);
          stdout.write("\b \b");
        }
      } else {
        value += character;
        stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

async function readPassword() {
  if (process.env.NEW_PASSWORD) return process.env.NEW_PASSWORD.trim();

  const password = await promptHidden("New password: ");
  const confirmation = await promptHidden("Confirm password: ");
  if (password !== confirmation) {
    throw new Error("Passwords do not match.");
  }
  return password;
}

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username) {
    console.error("Usage: node scripts/set-password.mjs <username>");
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }

  const password = await readPassword();
  if (password.length < 8 || password.length > 1024) {
    throw new Error("Password must be between 8 and 1024 characters.");
  }

  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const rows = await sql`
      update users
      set password_hash = ${await hashPassword(password)},
          updated_at = now()
      where lower(username) = ${username}
      returning username
    `;

    if (rows.length === 0) {
      console.error(`No user named ${username}.`);
      process.exit(1);
    }

    console.log(`Password updated for ${rows[0].username}.`);
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
