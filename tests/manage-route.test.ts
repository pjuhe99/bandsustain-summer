import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";

const { NextRequest } = await import("next/server");
const { getPool } = await import("../src/lib/db");
const { createMemory } = await import("../src/lib/memories");
const { PUT } = await import("../src/app/api/memories/manage/[token]/route");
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
  await pool.query("DELETE FROM memories");
});
after(async () => {
  await pool.end();
});

const input = () => ({
  question_id: qid,
  year: 2005,
  content: "계곡물이 차가웠다.",
  nickname: "테스터",
  emotion: "joy" as const,
  client_key: randomUUID(),
});

function putRequest(token: string, payload: unknown): InstanceType<typeof NextRequest> {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(payload));
  return new NextRequest(`http://localhost/api/memories/manage/${token}`, { method: "PUT", body: fd });
}

test("검토 중(hidden) 추억은 PUT 수정이 403으로 차단된다", async () => {
  const m = await createMemory(pool, input(), null);
  const [row] = await pool.query("SELECT manage_token FROM memories WHERE id=?", [m.id]);
  const token = (row as { manage_token: string }[])[0].manage_token;
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [m.id]);

  const res = await PUT(putRequest(token, { year: 2006, content: "수정시도", nickname: "n", emotion: "calm" }), {
    params: Promise.resolve({ token }),
  });
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.error, "hidden");
  // 원본이 바뀌지 않았는지 확인
  const [after] = await pool.query("SELECT content, year FROM memories WHERE id=?", [m.id]);
  const a = (after as { content: string; year: number }[])[0];
  assert.equal(a.content, "계곡물이 차가웠다.");
  assert.equal(Number(a.year), 2005);
});

test("공개(public) 추억은 PUT 수정이 정상 동작한다", async () => {
  const m = await createMemory(pool, input(), null);
  const [row] = await pool.query("SELECT manage_token FROM memories WHERE id=?", [m.id]);
  const token = (row as { manage_token: string }[])[0].manage_token;

  const res = await PUT(putRequest(token, { year: 2007, content: "수정됨", nickname: "n", emotion: "calm" }), {
    params: Promise.resolve({ token }),
  });
  assert.equal(res.status, 200);
  const [after] = await pool.query("SELECT content FROM memories WHERE id=?", [m.id]);
  assert.equal((after as { content: string }[])[0].content, "수정됨");
});
