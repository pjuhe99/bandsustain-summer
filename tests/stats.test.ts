import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory } = await import("../src/lib/memories");
const { getStats, getQuestionMetrics } = await import("../src/lib/stats");

const pool = getPool();
// 전용 테스트 질문(소재 태그가 고정되어 있어야 material_distribution을 결정적으로 검증 가능)
let qid: number;

before(async () => {
  const [res] = await pool.query(
    "INSERT INTO questions (category, text, material_tags, is_active) VALUES ('people','통계 테스트 질문', ?, 1)",
    [JSON.stringify(["가족", "바다"])]
  );
  qid = (res as { insertId: number }).insertId;
});

beforeEach(async () => {
  await pool.query("DELETE FROM question_events");
  await pool.query("DELETE FROM reports");
  await pool.query("DELETE FROM reactions");
  await pool.query("DELETE FROM memories");
});

after(async () => {
  await pool.query("DELETE FROM questions WHERE id = ?", [qid]);
  await pool.end();
});

const input = (over: Record<string, unknown> = {}) => ({
  question_id: qid,
  year: 2005,
  content: "통계용 추억",
  nickname: "테스터",
  emotion: "joy" as const,
  client_key: randomUUID(),
  ...over,
});

test("getStats: total_memories는 deleted 제외", async () => {
  await createMemory(pool, input({ year: 2005 }), null);
  const del = await createMemory(pool, input({ year: 2006 }), null);
  await pool.query("UPDATE memories SET status='deleted' WHERE id=?", [del.id]);

  const stats = await getStats(pool);
  assert.equal(stats.total_memories, 1);
});

test("getStats: daily는 최근 30일 배열(0으로 채워짐)이며 오늘 생성 건수가 마지막 항목에 반영된다", async () => {
  await createMemory(pool, input(), null);
  await createMemory(pool, input(), null);
  const stats = await getStats(pool);
  assert.equal(stats.daily.length, 30);
  assert.equal(stats.daily[stats.daily.length - 1].count, 2);
  assert.match(stats.daily[0].date, /^\d{4}-\d{2}-\d{2}$/);
});

test("getStats: year_distribution", async () => {
  await createMemory(pool, input({ year: 2005 }), null);
  await createMemory(pool, input({ year: 2005 }), null);
  await createMemory(pool, input({ year: 2010 }), null);

  const stats = await getStats(pool);
  assert.deepEqual(stats.year_distribution, [
    { year: 2005, count: 2 },
    { year: 2010, count: 1 },
  ]);
});

test("getStats: photo_rate = 사진 있는 비율, 데이터 없으면 null", async () => {
  const empty = await getStats(pool);
  assert.equal(empty.photo_rate, null);

  await createMemory(pool, input(), "2026/07/aaa.webp");
  await createMemory(pool, input(), null);
  const stats = await getStats(pool);
  assert.equal(stats.photo_rate, 0.5);
});

test("getStats: completion_rate = completes/starts (starts=0이면 null)", async () => {
  const empty = await getStats(pool);
  assert.equal(empty.completion_rate, null);

  await pool.query("INSERT INTO question_events (question_id, event) VALUES (?,'start'),(?,'start'),(?,'complete')", [
    qid,
    qid,
    qid,
  ]);
  const stats = await getStats(pool);
  assert.equal(stats.completion_rate, 0.5);
});

test("getStats: view_to_complete_rate = completes/views", async () => {
  await pool.query(
    "INSERT INTO question_events (question_id, event) VALUES (?,'view'),(?,'view'),(?,'view'),(?,'view'),(?,'complete')",
    [qid, qid, qid, qid, qid]
  );
  const stats = await getStats(pool);
  assert.equal(stats.view_to_complete_rate, 0.25);
});

test("getStats: emotion_distribution", async () => {
  await createMemory(pool, input({ emotion: "joy" }), null);
  await createMemory(pool, input({ emotion: "calm" }), null);
  await createMemory(pool, input({ emotion: "joy" }), null);
  const stats = await getStats(pool);
  const joy = stats.emotion_distribution.find((e) => e.emotion === "joy");
  const calm = stats.emotion_distribution.find((e) => e.emotion === "calm");
  assert.equal(joy?.count, 2);
  assert.equal(calm?.count, 1);
});

test("getStats: material_distribution은 질문 material_tags 기준 앱단 집계(deleted 제외)", async () => {
  await createMemory(pool, input(), null);
  const del = await createMemory(pool, input(), null);
  await pool.query("UPDATE memories SET status='deleted' WHERE id=?", [del.id]);

  const stats = await getStats(pool);
  const family = stats.material_distribution.find((m) => m.material === "가족");
  const sea = stats.material_distribution.find((m) => m.material === "바다");
  assert.equal(family?.count, 1);
  assert.equal(sea?.count, 1);
});

test("getStats: report_summary(hidden 대기/총 신고/삭제)", async () => {
  const m = await createMemory(pool, input(), null);
  await pool.query("INSERT INTO reports (memory_id, ip_hash, cycle) VALUES (?,?,0),(?,?,0)", [m.id, "h1", m.id, "h2"]);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [m.id]);

  const del = await createMemory(pool, input(), null);
  await pool.query("UPDATE memories SET status='deleted' WHERE id=?", [del.id]);

  const stats = await getStats(pool);
  assert.equal(stats.report_summary.pending_hidden, 1);
  assert.equal(stats.report_summary.total_reports, 2);
  assert.equal(stats.report_summary.deleted, 1);
});

test("getQuestionMetrics: 질문별 노출/변경/시작/완료 집계", async () => {
  await pool.query(
    "INSERT INTO question_events (question_id, event) VALUES (?,'view'),(?,'view'),(?,'skip'),(?,'start'),(?,'complete')",
    [qid, qid, qid, qid, qid]
  );
  const metrics = await getQuestionMetrics(pool);
  const row = metrics.find((m) => m.id === qid);
  assert.equal(row?.views, 2);
  assert.equal(row?.skips, 1);
  assert.equal(row?.starts, 1);
  assert.equal(row?.completes, 1);
  assert.equal(row?.is_active, true);
  assert.deepEqual(row?.material_tags, ["가족", "바다"]);
});
