import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
// 실제 자격증명 파일을 그대로 재사용하되 UPLOAD_DIR만 테스트용 임시 디렉토리로 덮어써서
// 사진 업로드가 실제 서비스 업로드 폴더를 오염시키지 않게 한다.
const { readFileSync, writeFileSync } = await import("node:fs");
const uploadDir = mkdtempSync(join(tmpdir(), "summer-route-uploads-"));
const realCredsPath = "/var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials";
const realCreds = readFileSync(realCredsPath, "utf8");
const testCreds = realCreds.replace(/^UPLOAD_DIR=.*$/m, `UPLOAD_DIR=${uploadDir}`);
process.env.DB_CREDENTIALS_PATH = join(uploadDir, "creds.env");
writeFileSync(process.env.DB_CREDENTIALS_PATH, testCreds);

const { NextRequest } = await import("next/server");
const { getPool } = await import("../src/lib/db");
const { POST } = await import("../src/app/api/memories/route");
const { __resetRateLimits } = await import("../src/lib/ratelimit");

const pool = getPool();
let qid: number;

before(async () => {
  const [r] = await pool.query("SELECT id FROM questions WHERE is_active = 1 LIMIT 1");
  qid = (r as { id: number }[])[0].id;
});
beforeEach(async () => {
  __resetRateLimits();
  await pool.query("DELETE FROM reports");
  await pool.query("DELETE FROM reactions");
  await pool.query("DELETE FROM memories");
  await pool.query("DELETE FROM filter_blocks");
  await pool.query("DELETE FROM question_events");
});
after(async () => {
  await pool.end();
  rmSync(uploadDir, { recursive: true, force: true });
});

function makeRequest(payload: unknown, photo?: { buf: Buffer; name: string; type: string }): InstanceType<typeof NextRequest> {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(payload));
  if (photo) {
    fd.set("photo", new File([new Uint8Array(photo.buf)], photo.name, { type: photo.type }));
  }
  return new NextRequest("http://localhost/api/memories", { method: "POST", body: fd });
}

const basePayload = (over: Record<string, unknown> = {}) => ({
  question_id: qid,
  year: 2005,
  content: "계곡물이 차가웠다.",
  nickname: "테스터",
  emotion: "joy",
  client_key: randomUUID(),
  ...over,
});

test("잘못된 payload는 400 invalid, 아무 것도 저장하지 않는다", async () => {
  const res = await POST(makeRequest({ bad: true }));
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, "invalid");
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 0);
});

test("필터 차단 시 409 filtered + filter_blocks 기록, 글 미저장", async () => {
  const res = await POST(makeRequest(basePayload({ content: "010-1234-5678로 연락주세요" })));
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.error, "filtered");
  assert.ok(body.rule);
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 0);
  const [fb] = await pool.query("SELECT COUNT(*) c FROM filter_blocks");
  assert.equal((fb as { c: number }[])[0].c, 1);
});

test("지원하지 않는 사진 형식은 422 photo, 글도 저장하지 않는다", async () => {
  const res = await POST(makeRequest(basePayload(), { buf: Buffer.from("not-an-image"), name: "a.gif", type: "image/gif" }));
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.error, "photo");
  assert.ok(body.code);
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 0);
});

test("정상 게시는 201 + id/manage_token/year 반환, complete 이벤트 기록", async () => {
  const res = await POST(makeRequest(basePayload()));
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.id);
  assert.equal(body.manage_token.length, 43);
  assert.equal(body.year, 2005);
  const [ev] = await pool.query("SELECT COUNT(*) c FROM question_events WHERE event='complete'");
  assert.equal((ev as { c: number }[])[0].c, 1);
});

test("사진 포함 게시는 photo_path가 저장된다", async () => {
  const jpeg = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 1, g: 2, b: 3 } } }).jpeg().toBuffer();
  const res = await POST(makeRequest(basePayload(), { buf: jpeg, name: "p.jpg", type: "image/jpeg" }));
  assert.equal(res.status, 201);
  const body = await res.json();
  const [rows] = await pool.query("SELECT photo_path FROM memories WHERE id = ?", [body.id]);
  const photoPath = (rows as { photo_path: string | null }[])[0].photo_path;
  assert.ok(photoPath && photoPath.endsWith(".webp"));
});

test("중복 제출(같은 client_key)은 complete 이벤트를 다시 기록하지 않는다", async () => {
  const key = randomUUID();
  const first = await POST(makeRequest(basePayload({ client_key: key })));
  assert.equal(first.status, 201);
  const second = await POST(makeRequest(basePayload({ client_key: key })));
  assert.equal(second.status, 201);
  const secondBody = await second.json();
  assert.equal(secondBody.duplicated, true);
  const [ev] = await pool.query("SELECT COUNT(*) c FROM question_events WHERE event='complete'");
  assert.equal((ev as { c: number }[])[0].c, 1);
});

test("존재하지 않는 질문 id는 404, 아무 것도 저장하지 않는다(FK 500 방지)", async () => {
  const res = await POST(makeRequest(basePayload({ question_id: 999999999 })));
  assert.equal(res.status, 404);
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 0);
});

test("비활성 질문으로의 작성은 400 inactive", async () => {
  await pool.query("UPDATE questions SET is_active=0 WHERE id=?", [qid]);
  try {
    const res = await POST(makeRequest(basePayload()));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, "inactive");
    const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
    assert.equal((cnt as { c: number }[])[0].c, 0);
  } finally {
    await pool.query("UPDATE questions SET is_active=1 WHERE id=?", [qid]);
  }
});
