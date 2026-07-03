import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "event");
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const qid = Number(body?.question_id);
  if (!Number.isInteger(qid) || qid <= 0 || body?.event !== "start") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const pool = getPool();
  // 존재하지 않거나 비활성인 질문에 대한 이벤트는 통계 오염이므로 기록하지 않는다.
  const [rows] = await pool.query("SELECT 1 FROM questions WHERE id = ? AND is_active = 1", [qid]);
  if ((rows as unknown[]).length === 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  await pool.query("INSERT INTO question_events (question_id, event) VALUES (?, 'start')", [qid]);
  return new NextResponse(null, { status: 204 });
}
