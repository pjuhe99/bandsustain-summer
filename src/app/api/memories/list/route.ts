import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { listByYear, listFiltered } from "@/lib/memories";
import { EMOTIONS, MATERIALS, MIN_YEAR, currentYearKST, type Emotion } from "@/lib/constants";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 20;

function badRequest(message: string) {
  return NextResponse.json({ error: "invalid", message }, { status: 400 });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;

  const limitParam = sp.get("limit");
  let limit = DEFAULT_LIMIT;
  if (limitParam != null) {
    const n = Number(limitParam);
    if (!Number.isInteger(n) || n <= 0) return badRequest("잘못된 limit이에요.");
    limit = Math.min(n, MAX_LIMIT);
  }

  const beforeIdParam = sp.get("before_id");
  let beforeId: number | undefined;
  if (beforeIdParam != null) {
    const n = Number(beforeIdParam);
    if (!Number.isInteger(n) || n <= 0) return badRequest("잘못된 before_id예요.");
    beforeId = n;
  }

  const pool = getPool();
  const yearParam = sp.get("year");

  if (yearParam != null) {
    if (!/^\d{4}$/.test(yearParam)) return badRequest("잘못된 연도예요.");
    const year = Number(yearParam);
    if (year < MIN_YEAR || year > currentYearKST()) return badRequest("잘못된 연도예요.");
    const rows = await listByYear(pool, year, { limit: limit + 1, beforeId });
    return NextResponse.json({ memories: rows.slice(0, limit), has_more: rows.length > limit });
  }

  const emotionParam = sp.get("emotion");
  let emotion: Emotion | undefined;
  if (emotionParam != null) {
    if (!(EMOTIONS as readonly string[]).includes(emotionParam)) return badRequest("잘못된 감정이에요.");
    emotion = emotionParam as Emotion;
  }

  const materialParam = sp.get("material");
  let material: string | undefined;
  if (materialParam != null) {
    if (!(MATERIALS as readonly string[]).includes(materialParam)) return badRequest("잘못된 소재예요.");
    material = materialParam;
  }

  const rows = await listFiltered(pool, { emotion, material, limit: limit + 1, beforeId });
  return NextResponse.json({ memories: rows.slice(0, limit), has_more: rows.length > limit });
}
