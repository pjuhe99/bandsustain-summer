import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { pickQuestion, type DrawCandidate } from "@/lib/draw";
import type { Category } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const exclude = (sp.get("exclude") ?? "").split(",").map(Number).filter(Number.isInteger);
  const lastCategory = (sp.get("last_category") as Category) || null;
  const skipped = Number(sp.get("skipped"));
  const pool = getPool();
  const [rows] = await pool.query("SELECT id, category, text, material_tags FROM questions WHERE is_active = 1");
  const candidates = (rows as { id: number; category: Category; text: string; material_tags: string | string[] }[]).map(
    (r) => ({ ...r, material_tags: typeof r.material_tags === "string" ? JSON.parse(r.material_tags) : r.material_tags }) as DrawCandidate
  );
  const question = pickQuestion(candidates, exclude, lastCategory);
  const events: [number, string][] = [];
  if (Number.isInteger(skipped) && skipped > 0) events.push([skipped, "skip"]);
  if (question) events.push([question.id, "view"]);
  if (events.length) await pool.query("INSERT INTO question_events (question_id, event) VALUES ?", [events]);
  const remaining = candidates.filter((c) => !exclude.includes(c.id) && c.id !== question?.id).length;
  return NextResponse.json({ question, remaining });
}
