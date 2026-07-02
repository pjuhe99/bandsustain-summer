import { readFileSync } from "node:fs";
import { getPool } from "../src/lib/db";

const rows: { category: string; text: string; materials: string[] }[] = JSON.parse(
  readFileSync(new URL("../db/questions-seed.json", import.meta.url), "utf8")
);
const pool = getPool();
let inserted = 0;
for (const r of rows) {
  const [exist] = await pool.query("SELECT id FROM questions WHERE text = ?", [r.text]);
  if ((exist as unknown[]).length > 0) continue;
  await pool.query("INSERT INTO questions (category, text, material_tags) VALUES (?, ?, ?)", [
    r.category, r.text, JSON.stringify(r.materials),
  ]);
  inserted++;
}
console.log(`inserted=${inserted} total=${rows.length}`);
await pool.end();
