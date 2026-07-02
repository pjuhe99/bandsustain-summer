import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");

test("테스트 DB에 6개 테이블이 존재한다", async () => {
  const pool = getPool();
  const [rows] = await pool.query("SHOW TABLES");
  const names = (rows as Record<string, string>[]).map((r) => Object.values(r)[0]).sort();
  assert.deepEqual(names, ["filter_blocks", "memories", "question_events", "questions", "reactions", "reports"]);
  await pool.end();
});
