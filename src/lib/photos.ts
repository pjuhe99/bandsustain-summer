// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join, dirname, normalize } from "node:path";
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

// 교체·삭제·중복제출로 더 이상 참조되지 않는 webp를 지운다. 파일이 이미 없으면 조용히 무시.
// relPath는 항상 우리가 생성한 "YYYY/MM/name.webp" 형태여야 하며, 경로 이탈은 차단한다.
export async function deletePhoto(relPath: string | null | undefined, uploadDir: string): Promise<void> {
  if (!relPath) return;
  const norm = normalize(relPath);
  if (norm.startsWith("..") || norm.startsWith("/") || norm.includes("\0")) return;
  try {
    await unlink(join(uploadDir, norm));
  } catch {
    // ENOENT 등은 무시 — 정리 실패가 요청 흐름을 막지 않는다.
  }
}
