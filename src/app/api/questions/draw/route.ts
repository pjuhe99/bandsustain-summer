import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { pickQuestion, type DrawCandidate } from "@/lib/draw";
import type { Category } from "@/lib/constants";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, "draw");
  if (limited) return limited;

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
  // skip 이벤트는 실제 활성 질문(현재 후보군)에 대해서만 기록해 통계 오염을 막는다.
  if (Number.isInteger(skipped) && skipped > 0 && candidates.some((c) => c.id === skipped)) {
    events.push([skipped, "skip"]);
  }
  if (question) events.push([question.id, "view"]);
  if (events.length) await pool.query("INSERT INTO question_events (question_id, event) VALUES ?", [events]);
  const remaining = candidates.filter((c) => !exclude.includes(c.id) && c.id !== question?.id).length;
  return NextResponse.json({ question, remaining });
}
