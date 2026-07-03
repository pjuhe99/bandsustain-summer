import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory } = await import("../src/lib/memories");
const { reportMemory } = await import("../src/lib/reports");
const { searchAdminMemories, republishMemory, deleteMemoryAdmin, listRecentFilterBlocks } = await import(
  "../src/lib/adminMemories"
);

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
  await pool.query("DELETE FROM filter_blocks");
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

test("검색: 연도/닉네임/문구/상태 필터가 각각 동작", async () => {
  const a = await createMemory(pool, input({ year: 2005, nickname: "가나다", content: "계곡물이 차가웠다." }), null);
  await createMemory(pool, input({ year: 2010, nickname: "라마바", content: "바다에서 놀았다." }), null);

  const byYear = await searchAdminMemories(pool, { year: 2005, nickname: "", content: "", material: "", status: "all" });
  assert.equal(byYear.length, 1);
  assert.equal(byYear[0].id, a.id);

  const byNickname = await searchAdminMemories(pool, { year: null, nickname: "가나다", content: "", material: "", status: "all" });
  assert.equal(byNickname.length, 1);
  assert.equal(byNickname[0].id, a.id);

  const byContent = await searchAdminMemories(pool, { year: null, nickname: "", content: "계곡물", material: "", status: "all" });
  assert.equal(byContent.length, 1);
  assert.equal(byContent[0].id, a.id);
});

test("검색: LIKE 와일드카드(%, _)는 리터럴로 취급된다", async () => {
  await createMemory(pool, input({ content: "계곡물이 차가웠다." }), null);
  await createMemory(pool, input({ content: "바다에서 놀았다." }), null);
  // '%'/'_'만으로 전체를 매칭하면 안 된다(이스케이프 전 버그).
  const pct = await searchAdminMemories(pool, { year: null, nickname: "", content: "%", material: "", status: "all" });
  assert.equal(pct.length, 0);
  const und = await searchAdminMemories(pool, { year: null, nickname: "", content: "_", material: "", status: "all" });
  assert.equal(und.length, 0);
});

test("검색: beforeId 커서로 이후 페이지를 가져온다", async () => {
  const a = await createMemory(pool, input(), null);
  const b = await createMemory(pool, input(), null);
  const c = await createMemory(pool, input(), null);
  const page1 = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "all" }, 2);
  assert.deepEqual(page1.map((r) => r.id), [c.id, b.id]);
  const page2 = await searchAdminMemories(
    pool,
    { year: null, nickname: "", content: "", material: "", status: "all", beforeId: b.id },
    2
  );
  assert.deepEqual(page2.map((r) => r.id), [a.id]);
});

test("검색: 상태 필터(hidden) + 신고 수는 현재 cycle 기준", async () => {
  const m = await createMemory(pool, input(), null);
  await reportMemory(pool, m.id, "hash-a");
  await reportMemory(pool, m.id, "hash-b");
  await reportMemory(pool, m.id, "hash-c");

  const hidden = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "hidden" });
  assert.equal(hidden.length, 1);
  assert.equal(hidden[0].status, "hidden");
  assert.equal(hidden[0].report_count, 3);

  const publicList = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "public" });
  assert.equal(publicList.length, 0);
});

test("재노출: hidden에서만 가능, report_cycle 증가하고 공개 복귀", async () => {
  const m = await createMemory(pool, input(), null);
  await reportMemory(pool, m.id, "hash-a");
  await reportMemory(pool, m.id, "hash-b");
  await reportMemory(pool, m.id, "hash-c");

  const before = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "hidden" });
  assert.equal(before[0].report_cycle, 0);

  const ok = await republishMemory(pool, m.id);
  assert.equal(ok, true);

  const after1 = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "public" });
  assert.equal(after1.length, 1);
  assert.equal(after1[0].report_cycle, 1);
  assert.equal(after1[0].report_count, 0);

  // public 상태에서는 재노출 불가
  const ok2 = await republishMemory(pool, m.id);
  assert.equal(ok2, false);
});

test("삭제: status='deleted'로 전환, 이후 검색에서 status=all로만 조회 가능", async () => {
  const m = await createMemory(pool, input(), null);
  const ok = await deleteMemoryAdmin(pool, m.id);
  assert.equal(ok, true);

  const all = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "all" });
  assert.equal(all[0].status, "deleted");

  const publicList = await searchAdminMemories(pool, { year: null, nickname: "", content: "", material: "", status: "public" });
  assert.equal(publicList.length, 0);
});

test("filter_blocks 최근 기록 조회", async () => {
  await pool.query("INSERT INTO filter_blocks (content, nickname, matched_rule) VALUES (?,?,?)", ["나쁜말", "익명", "profanity"]);
  const rows = await listRecentFilterBlocks(pool, 100);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].matched_rule, "profanity");
});
