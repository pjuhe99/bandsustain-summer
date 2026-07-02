import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createQuestion, updateQuestion } = await import("../src/lib/adminQuestions");

const pool = getPool();
let createdIds: number[] = [];

beforeEach(() => {
  createdIds = [];
});

after(async () => {
  if (createdIds.length) {
    await pool.query(`DELETE FROM questions WHERE id IN (${createdIds.map(() => "?").join(",")})`, createdIds);
  }
  await pool.end();
});

test("createQuestion: 신규 질문은 is_active=1로 생성된다", async () => {
  const id = await createQuestion(pool, { category: "people", text: "새 질문", material_tags: ["가족"] });
  createdIds.push(id);

  const [rows] = await pool.query("SELECT category, text, material_tags, is_active FROM questions WHERE id = ?", [id]);
  const row = (rows as { category: string; text: string; material_tags: string; is_active: number }[])[0];
  assert.equal(row.category, "people");
  assert.equal(row.text, "새 질문");
  assert.deepEqual(JSON.parse(row.material_tags), ["가족"]);
  assert.equal(row.is_active, 1);
});

test("updateQuestion: 텍스트/범주/태그를 부분 수정할 수 있다", async () => {
  const id = await createQuestion(pool, { category: "people", text: "원래 질문", material_tags: ["가족"] });
  createdIds.push(id);

  const ok = await updateQuestion(pool, id, { text: "수정된 질문", category: "food", material_tags: ["음식", "가족"] });
  assert.equal(ok, true);

  const [rows] = await pool.query("SELECT category, text, material_tags FROM questions WHERE id = ?", [id]);
  const row = (rows as { category: string; text: string; material_tags: string }[])[0];
  assert.equal(row.category, "food");
  assert.equal(row.text, "수정된 질문");
  assert.deepEqual(JSON.parse(row.material_tags), ["음식", "가족"]);
});

test("updateQuestion: is_active만 바꿔 비활성화/재활성화할 수 있다(삭제 없음)", async () => {
  const id = await createQuestion(pool, { category: "people", text: "비활성화 대상", material_tags: [] });
  createdIds.push(id);

  const ok1 = await updateQuestion(pool, id, { is_active: false });
  assert.equal(ok1, true);
  let [rows] = await pool.query("SELECT is_active FROM questions WHERE id = ?", [id]);
  assert.equal((rows as { is_active: number }[])[0].is_active, 0);

  const ok2 = await updateQuestion(pool, id, { is_active: true });
  assert.equal(ok2, true);
  [rows] = await pool.query("SELECT is_active FROM questions WHERE id = ?", [id]);
  assert.equal((rows as { is_active: number }[])[0].is_active, 1);
});

test("updateQuestion: 존재하지 않는 id는 false", async () => {
  const ok = await updateQuestion(pool, 999999999, { is_active: false });
  assert.equal(ok, false);
});

test("updateQuestion: 변경 필드가 없으면 false(no-op)", async () => {
  const id = await createQuestion(pool, { category: "people", text: "no-op", material_tags: [] });
  createdIds.push(id);
  const ok = await updateQuestion(pool, id, {});
  assert.equal(ok, false);
});
