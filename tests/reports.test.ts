import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory } = await import("../src/lib/memories");
const { reportMemory } = await import("../src/lib/reports");

const pool = getPool();
let qid: number;

before(async () => {
  const [r] = await pool.query("SELECT id FROM questions LIMIT 1");
  qid = (r as { id: number }[])[0].id;
});
beforeEach(async () => {
  await pool.query("DELETE FROM reports");
  await pool.query("DELETE FROM reactions");
  await pool.query("DELETE FROM memories");
});
after(async () => {
  await pool.end();
});

const input = (over: Record<string, unknown> = {}) => ({
  question_id: qid,
  year: 2005,
  content: "계곡물이 차가웠다.",
  nickname: "테스터",
  emotion: "joy" as const,
  client_key: randomUUID(),
  ...over,
});

test("서로 다른 ip_hash 3건이면 자동 hidden", async () => {
  const m = await createMemory(pool, input(), null);
  assert.equal(await reportMemory(pool, m.id, "hash-a"), "reported");
  assert.equal(await reportMemory(pool, m.id, "hash-b"), "reported");
  assert.equal(await reportMemory(pool, m.id, "hash-c"), "hidden");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as { status: string }[])[0].status, "hidden");
});

test("같은 ip_hash 중복 신고는 카운트되지 않음", async () => {
  const m = await createMemory(pool, input(), null);
  await reportMemory(pool, m.id, "hash-a");
  assert.equal(await reportMemory(pool, m.id, "hash-a"), "duplicate");
  await reportMemory(pool, m.id, "hash-a");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as { status: string }[])[0].status, "public");
});

test("재노출(cycle+1) 후에는 이전 신고와 분리 — 새로 3건 필요", async () => {
  const m = await createMemory(pool, input(), null);
  for (const h of ["a", "b", "c"]) await reportMemory(pool, m.id, h);
  // 관리자 재노출 시뮬레이션
  await pool.query("UPDATE memories SET status='public', report_cycle=report_cycle+1 WHERE id=?", [m.id]);
  assert.equal(await reportMemory(pool, m.id, "a"), "reported"); // 같은 해시도 새 cycle에선 유효
  assert.equal(await reportMemory(pool, m.id, "b"), "reported");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as { status: string }[])[0].status, "public"); // 아직 2건
});

test("존재하지 않는 memory는 not_found", async () => {
  assert.equal(await reportMemory(pool, 999999, "hash-a"), "not_found");
});

test("hidden 상태 memory는 not_found", async () => {
  const m = await createMemory(pool, input(), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [m.id]);
  assert.equal(await reportMemory(pool, m.id, "hash-a"), "not_found");
});

test("동시성: 서로 다른 해시 3건을 동시에 신고해도 hidden 전이는 정확히 1회", async () => {
  const m = await createMemory(pool, input(), null);
  const results = await Promise.all([
    reportMemory(pool, m.id, "conc-a"),
    reportMemory(pool, m.id, "conc-b"),
    reportMemory(pool, m.id, "conc-c"),
  ]);
  const hiddenCount = results.filter((r) => r === "hidden").length;
  assert.equal(hiddenCount, 1);
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as { status: string }[])[0].status, "hidden");
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM reports WHERE memory_id=?", [m.id]);
  assert.equal((cnt as { c: number }[])[0].c, 3);
});
