import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory } = await import("../src/lib/memories");
const { react } = await import("../src/lib/reactions");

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

test("같은 ip_hash는 반응 1개, 다른 이모지 선택 시 변경", async () => {
  const m = await createMemory(pool, input(), null);
  let c = await react(pool, m.id, "sun", "h1");
  assert.equal(c.sun, 1);
  c = await react(pool, m.id, "wave", "h1"); // 변경
  assert.deepEqual([c.sun, c.wave], [0, 1]);
  c = await react(pool, m.id, "wave", "h2"); // 다른 사람
  assert.equal(c.wave, 2);
});

test("반환값은 4개 이모지 키 전부를 포함한다", async () => {
  const m = await createMemory(pool, input(), null);
  const c = await react(pool, m.id, "heart", "h1");
  assert.deepEqual(Object.keys(c).sort(), ["heart", "sparkle", "sun", "wave"]);
  assert.equal(c.heart, 1);
  assert.equal(c.sparkle, 0);
});

test("같은 이모지를 다시 선택해도 카운트는 그대로(1)", async () => {
  const m = await createMemory(pool, input(), null);
  await react(pool, m.id, "sun", "h1");
  const c = await react(pool, m.id, "sun", "h1");
  assert.equal(c.sun, 1);
});
