import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory, getMemoryByToken, listByYear, updateMemoryByToken, deleteMemoryByToken } = await import(
  "../src/lib/memories"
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

test("토큰으로 수정 성공, 필터는 수정에도 적용됨(서버 라우트에서)", async () => {
  const m = await createMemory(pool, input(), null);
  const ok = await updateMemoryByToken(pool, m.manage_token, { year: 2001, content: "수정된 추억", nickname: "테스터", emotion: "calm" });
  assert.ok(ok);
  const after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.content, "수정된 추억");
  assert.equal(after?.year, 2001);
});

test("삭제는 soft delete, 공개 목록에서 사라진다", async () => {
  const m = await createMemory(pool, input(), null);
  assert.ok(await deleteMemoryByToken(pool, m.manage_token));
  assert.equal((await listByYear(pool, 2005, { limit: 10 })).length, 0);
  const after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.status, "deleted");
});

test("deleted 상태에선 수정 불가", async () => {
  const m = await createMemory(pool, input(), null);
  await deleteMemoryByToken(pool, m.manage_token);
  assert.equal(await updateMemoryByToken(pool, m.manage_token, { year: 2001, content: "x", nickname: "n", emotion: "joy" }), false);
});

test("없는 토큰은 false", async () => {
  assert.equal(await deleteMemoryByToken(pool, "no-such-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), false);
});

test("사진: undefined는 유지, null은 제거, 문자열은 교체", async () => {
  const m = await createMemory(pool, input(), "2020/01/old.webp");
  await updateMemoryByToken(pool, m.manage_token, { year: 2005, content: "유지", nickname: "테스터", emotion: "joy" });
  let after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.photo_path, "2020/01/old.webp");

  await updateMemoryByToken(pool, m.manage_token, {
    year: 2005,
    content: "교체",
    nickname: "테스터",
    emotion: "joy",
    photoRelPath: "2020/02/new.webp",
  });
  after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.photo_path, "2020/02/new.webp");

  await updateMemoryByToken(pool, m.manage_token, {
    year: 2005,
    content: "제거",
    nickname: "테스터",
    emotion: "joy",
    photoRelPath: null,
  });
  after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.photo_path, null);
});
