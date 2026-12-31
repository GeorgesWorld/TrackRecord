import "server-only";

import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import {
  coverCandidates,
  coverSourceHash,
  coverWidths,
  isProxyableCoverSource,
  type CoverSize,
  type CoverWidth,
} from "@/lib/covers";
import { getDb } from "@/lib/db/client";
import { albumArt } from "@/lib/db/schema";

export type CoverFormat = "webp" | "avif";

const CACHE_DIR =
  process.env.COVER_CACHE_DIR?.trim() ||
  path.join(process.cwd(), ".cache", "covers");
const MAX_UPSTREAM_BYTES = 25 * 1024 * 1024;
const MAX_CACHE_BYTES =
  Math.max(1, Number(process.env.COVER_CACHE_MAX_MB) || 512) * 1024 * 1024;
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;
const USER_AGENT =
  "TrackRecord/2.3 (https://github.com/GeorgesWorld/TrackRecord)";
const LOCAL_ART_PATTERN =
  /^\/api\/album-art\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\?|$)/i;

const inFlight = new Map<string, Promise<Buffer | null>>();
let lastPruneAt = 0;

export function isCoverWidth(value: number): value is CoverWidth {
  return (coverWidths as readonly number[]).includes(value);
}

function cachePath(hash: string, width: CoverWidth, format: CoverFormat) {
  return path.join(
    /*turbopackIgnore: true*/ CACHE_DIR,
    hash.slice(0, 2),
    `${hash}-${width}.${format}`,
  );
}

async function sourceBuffer(src: string, width: CoverWidth): Promise<Buffer | null> {
  const local = LOCAL_ART_PATTERN.exec(src);
  if (local) {
    const row = await getDb().query.albumArt.findFirst({
      where: eq(albumArt.albumId, local[1]),
    });
    return row ? Buffer.from(row.data) : null;
  }

  let base: URL;
  try {
    base = new URL(src);
    base.protocol = "https:";
  } catch {
    return null;
  }

  const requested: CoverSize =
    width <= 250 ? 250 : width <= 640 ? 500 : 1200;
  const candidates =
    base.hostname.toLowerCase() === "coverartarchive.org" ||
    base.hostname.toLowerCase().endsWith(".coverartarchive.org")
      ? coverCandidates(base.toString(), requested)
      : [base.toString()];

  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        cache: "no-store",
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) continue;

      const declaredLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_UPSTREAM_BYTES) {
        continue;
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (contentType && !contentType.toLowerCase().startsWith("image/")) {
        continue;
      }

      const data = Buffer.from(await response.arrayBuffer());
      if (data.length === 0 || data.length > MAX_UPSTREAM_BYTES) continue;
      return data;
    } catch {
      // Try the next smaller CAA size or fall through to a miss.
    }
  }

  return null;
}

async function encodeCover(
  input: Buffer,
  width: CoverWidth,
  format: CoverFormat,
): Promise<Buffer> {
  const image = sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width, withoutEnlargement: true });

  if (format === "avif") {
    return image.avif({ quality: width >= 960 ? 50 : 55, effort: 3 }).toBuffer();
  }

  return image.webp({ quality: width <= 320 ? 78 : 82, effort: 4 }).toBuffer();
}

async function pruneCache(): Promise<void> {
  if (Date.now() - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = Date.now();

  try {
    const entries: { file: string; size: number; mtimeMs: number }[] = [];
    const root = await readdir(/*turbopackIgnore: true*/ CACHE_DIR, {
      withFileTypes: true,
    });
    for (const entry of root) {
      if (!entry.isDirectory()) continue;
      const folder = path.join(
        /*turbopackIgnore: true*/ CACHE_DIR,
        entry.name,
      );
      const files = await readdir(/*turbopackIgnore: true*/ folder);
      for (const name of files) {
        const file = path.join(/*turbopackIgnore: true*/ folder, name);
        try {
          const info = await stat(file);
          if (info.isFile()) {
            entries.push({ file, size: info.size, mtimeMs: info.mtimeMs });
          }
        } catch {
          // Ignore files removed while scanning.
        }
      }
    }

    let total = entries.reduce((sum, entry) => sum + entry.size, 0);
    if (total <= MAX_CACHE_BYTES) return;

    entries.sort((left, right) => left.mtimeMs - right.mtimeMs);
    for (const entry of entries) {
      if (total <= MAX_CACHE_BYTES * 0.8) break;
      await unlink(entry.file).catch(() => undefined);
      total -= entry.size;
    }
  } catch {
    // The cache is optional; pruning errors should not affect responses.
  }
}

export async function getCoverImage(
  src: string,
  width: CoverWidth,
  format: CoverFormat,
): Promise<Buffer | null> {
  if (!isProxyableCoverSource(src)) return null;

  const hash = coverSourceHash(src);
  const file = cachePath(hash, width, format);

  try {
    return await readFile(/*turbopackIgnore: true*/ file);
  } catch {
    // Cache miss.
  }

  const existing = inFlight.get(file);
  if (existing) return existing;

  const pending = (async () => {
    const source = await sourceBuffer(src, width);
    if (!source) return null;

    try {
      const encoded = await encodeCover(source, width, format);
      await mkdir(path.dirname(file), { recursive: true });
      const temp = `${file}.${process.pid}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.tmp`;
      try {
        await writeFile(/*turbopackIgnore: true*/ temp, encoded);
        await rename(/*turbopackIgnore: true*/ temp, file);
      } catch (error) {
        await unlink(/*turbopackIgnore: true*/ temp).catch(() => undefined);
        throw error;
      }
      void pruneCache();
      return encoded;
    } catch (error) {
      console.error("Cover image processing failed", {
        width,
        format,
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  })().finally(() => {
    inFlight.delete(file);
  });

  inFlight.set(file, pending);
  return pending;
}
