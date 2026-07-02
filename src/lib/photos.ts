// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { mkdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp"]);

export class PhotoError extends Error {
  constructor(public code: "unsupported" | "too_large" | "invalid") { super(code); }
}

export async function processAndSavePhoto(buf: Buffer, uploadDir: string, now: Date = new Date()): Promise<{ relPath: string }> {
  if (buf.length > MAX_PHOTO_BYTES) throw new PhotoError("too_large");
  let meta: sharp.Metadata;
  try { meta = await sharp(buf, { failOn: "none" }).metadata(); }
  catch { throw new PhotoError("invalid"); }
  if (!meta.format || !ALLOWED.has(meta.format)) throw new PhotoError("unsupported");
  const out = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const name = randomBytes(16).toString("base64url"); // 22자
  const relPath = `${yyyy}/${mm}/${name}.webp`;
  const abs = join(uploadDir, relPath);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, out);
  return { relPath };
}
