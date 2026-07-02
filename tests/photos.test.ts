import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { processAndSavePhoto, PhotoError } from "../src/lib/photos";

const dir = mkdtempSync(join(tmpdir(), "summer-photos-"));

async function jpegWithExif(): Promise<Buffer> {
  return sharp({ create: { width: 2400, height: 1200, channels: 3, background: { r: 120, g: 200, b: 255 } } })
    .jpeg().withMetadata({ exif: { IFD0: { Software: "test-camera", ImageDescription: "gps-here" } } }).toBuffer();
}

test("JPEG → webp 변환, 장변 1600 이하, EXIF 제거", async () => {
  const { relPath } = await processAndSavePhoto(await jpegWithExif(), dir, new Date("2026-07-02"));
  assert.match(relPath, /^2026\/07\/[A-Za-z0-9_-]{22}\.webp$/);
  const meta = await sharp(join(dir, relPath)).metadata();
  assert.equal(meta.format, "webp");
  assert.ok((meta.width ?? 0) <= 1600 && (meta.height ?? 0) <= 1600);
  assert.equal(meta.exif, undefined);
});
test("지원하지 않는 형식 거부", async () => {
  await assert.rejects(processAndSavePhoto(Buffer.from("GIF89a...."), dir), (e: PhotoError) => e.code === "unsupported" || e.code === "invalid");
});
test("10MB 초과 거부", async () => {
  await assert.rejects(processAndSavePhoto(Buffer.alloc(10 * 1024 * 1024 + 1), dir), (e: PhotoError) => e.code === "too_large");
});
test("작은 이미지는 확대하지 않는다", async () => {
  const small = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#fff" } }).png().toBuffer();
  const { relPath } = await processAndSavePhoto(small, dir);
  const meta = await sharp(join(dir, relPath)).metadata();
  assert.equal(meta.width, 300);
});
