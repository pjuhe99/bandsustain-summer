import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const qid = Number(body?.question_id);
  if (!Number.isInteger(qid) || qid <= 0 || body?.event !== "start") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  await getPool().query("INSERT INTO question_events (question_id, event) VALUES (?, 'start')", [qid]);
  return new NextResponse(null, { status: 204 });
}
