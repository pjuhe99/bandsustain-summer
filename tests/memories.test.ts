import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory, getMemoryByToken, listByYear, listFiltered, getRandomMemory, listYearCounts } = await import(
  "../src/lib/memories"
);
const { newManageToken } = await import("../src/lib/token");
const { hashIp, getClientIp } = await import("../src/lib/iphash");

const pool = getPool();
let qid: number;
let qidMaterial: number; // question with known material_tags for listFiltered test

before(async () => {
  const [r] = await pool.query("SELECT id FROM questions LIMIT 1");
  qid = (r as { id: number }[])[0].id;
  const [rows] = await pool.query(
    "SELECT id FROM questions WHERE JSON_CONTAINS(material_tags, JSON_QUOTE('바다')) LIMIT 1"
  );
  const found = (rows as { id: number }[])[0];
  qidMaterial = found ? found.id : qid;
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

test("manage_token은 43자, 게시 후 토큰 조회 가능", async () => {
  const r = await createMemory(pool, input(), null);
  assert.equal(r.manage_token.length, 43);
  const m = await getMemoryByToken(pool, r.manage_token);
  assert.equal(m?.content, "계곡물이 차가웠다.");
});

test("getMemoryByToken은 status 무관 조회(hidden 포함)", async () => {
  const r = await createMemory(pool, input(), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [r.id]);
  const m = await getMemoryByToken(pool, r.manage_token);
  assert.equal(m?.status, "hidden");
});

test("존재하지 않는 토큰은 null", async () => {
  const m = await getMemoryByToken(pool, newManageToken());
  assert.equal(m, null);
});

test("같은 client_key 재제출은 중복 생성 없이 기존 행 반환 (멱등)", async () => {
  const key = randomUUID();
  const a = await createMemory(pool, input({ client_key: key }), null);
  const b = await createMemory(pool, input({ client_key: key }), null);
  assert.equal(a.id, b.id);
  assert.equal(b.duplicated, true);
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 1);
});

test("연도별 목록은 public만, 최신순", async () => {
  const a = await createMemory(pool, input({ content: "첫번째" }), null);
  await createMemory(pool, input({ content: "두번째" }), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [a.id]);
  const list = await listByYear(pool, 2005, { limit: 10 });
  assert.equal(list.length, 1);
  assert.equal(list[0].content, "두번째");
});

test("연도별 목록은 beforeId 이후(더 작은 id)만 반환", async () => {
  const a = await createMemory(pool, input({ content: "첫번째" }), null);
  const b = await createMemory(pool, input({ content: "두번째" }), null);
  const list = await listByYear(pool, 2005, { limit: 10, beforeId: b.id });
  assert.equal(list.length, 1);
  assert.equal(list[0].id, a.id);
});

test("hashIp는 64자 hex이고 결정적", () => {
  assert.match(hashIp("1.2.3.4", "sec"), /^[0-9a-f]{64}$/);
  assert.equal(hashIp("1.2.3.4", "sec"), hashIp("1.2.3.4", "sec"));
});

test("getClientIp는 X-Forwarded-For 마지막 값을 읽고 없으면 0.0.0.0", () => {
  const h1 = new Headers({ "x-forwarded-for": "9.9.9.9, 1.1.1.1" });
  assert.equal(getClientIp({ headers: h1 }), "1.1.1.1");
  const h2 = new Headers();
  assert.equal(getClientIp({ headers: h2 }), "0.0.0.0");
});

test("getClientIp: 단일 값이면 그 값을 그대로 사용", () => {
  const h = new Headers({ "x-forwarded-for": "1.2.3.4" });
  assert.equal(getClientIp({ headers: h }), "1.2.3.4");
});

test("getClientIp: 위조된 첫 값이 있어도 Apache가 append한 마지막 값을 신뢰", () => {
  const h = new Headers({ "x-forwarded-for": "9.9.9.9, 5.6.7.8" });
  assert.equal(getClientIp({ headers: h }), "5.6.7.8");
});

test("getClientIp: 헤더 없으면 0.0.0.0", () => {
  const h = new Headers();
  assert.equal(getClientIp({ headers: h }), "0.0.0.0");
});

test("getRandomMemory는 excludeIds 제외", async () => {
  const a = await createMemory(pool, input(), null);
  const b = await createMemory(pool, input(), null);
  const m = await getRandomMemory(pool, [a.id]);
  assert.equal(m?.id, b.id);
});

test("getRandomMemory는 public만 대상으로 한다", async () => {
  const a = await createMemory(pool, input(), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [a.id]);
  const m = await getRandomMemory(pool, []);
  assert.equal(m, null);
});

test("listFiltered는 emotion으로 필터링한다", async () => {
  await createMemory(pool, input({ emotion: "joy", content: "기쁜기억" }), null);
  await createMemory(pool, input({ emotion: "calm", content: "평온기억" }), null);
  const list = await listFiltered(pool, { emotion: "calm", limit: 10 });
  assert.equal(list.length, 1);
  assert.equal(list[0].content, "평온기억");
});

test("listFiltered는 material로 필터링한다(JSON_CONTAINS)", async () => {
  await createMemory(pool, input({ question_id: qidMaterial, content: "바다기억" }), null);
  await createMemory(pool, input({ question_id: qid, content: "다른기억" }), null);
  const list = await listFiltered(pool, { material: "바다", limit: 10 });
  assert.ok(list.some((m) => m.content === "바다기억"));
  assert.ok(!list.some((m) => m.content === "다른기억"));
});

test("listFiltered도 public만 대상으로 한다", async () => {
  const a = await createMemory(pool, input({ emotion: "joy" }), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [a.id]);
  const list = await listFiltered(pool, { emotion: "joy", limit: 10 });
  assert.equal(list.length, 0);
});

test("감정+소재 조합 필터", async () => {
  await createMemory(pool, input({ emotion: "longing", content: "그리운 여름" }), null);
  await createMemory(pool, input({ emotion: "joy", content: "즐거운 여름" }), null);
  const byEmotion = await listFiltered(pool, { emotion: "longing", limit: 10 });
  assert.equal(byEmotion.length, 1);
  assert.equal(byEmotion[0].content, "그리운 여름");
  // 소재는 시드 질문의 material_tags 사용: qid 질문의 첫 태그로 조회
  const [qrow] = await pool.query("SELECT material_tags FROM questions WHERE id=?", [qid]);
  const tag = JSON.parse((qrow as { material_tags: string }[])[0].material_tags)[0];
  const byMaterial = await listFiltered(pool, { material: tag, limit: 10 });
  assert.equal(byMaterial.length, 2);
});

test("listFiltered는 year와 emotion을 AND로 결합한다", async () => {
  await createMemory(pool, input({ year: 2001, emotion: "joy", content: "2001즐거움" }), null);
  await createMemory(pool, input({ year: 2001, emotion: "calm", content: "2001평온" }), null);
  await createMemory(pool, input({ year: 2002, emotion: "joy", content: "2002즐거움" }), null);
  const list = await listFiltered(pool, { year: 2001, emotion: "joy", limit: 10 });
  assert.equal(list.length, 1);
  assert.equal(list[0].content, "2001즐거움");
});

test("listYearCounts는 public 게시물 수를 연도별로 집계한다", async () => {
  await createMemory(pool, input({ year: 2005 }), null);
  await createMemory(pool, input({ year: 2005 }), null);
  const hidden = await createMemory(pool, input({ year: 2010 }), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [hidden.id]);
  const counts = await listYearCounts(pool);
  const y2005 = counts.find((c) => c.year === 2005);
  const y2010 = counts.find((c) => c.year === 2010);
  assert.equal(y2005?.cnt, 2);
  assert.equal(y2010, undefined);
});

test("게시된 추억은 질문 텍스트/재료 태그/반응 카운트를 포함한다", async () => {
  const r = await createMemory(pool, input(), null);
  await pool.query("INSERT INTO reactions (memory_id, emoji, ip_hash) VALUES (?, 'sun', ?)", [r.id, hashIp("1.1.1.1", "s")]);
  const list = await listByYear(pool, 2005, { limit: 10 });
  assert.equal(list[0].reactions.sun, 1);
  assert.equal(list[0].reactions.wave, 0);
  assert.ok(typeof list[0].question_text === "string" && list[0].question_text.length > 0);
  assert.ok(Array.isArray(list[0].material_tags));
});
