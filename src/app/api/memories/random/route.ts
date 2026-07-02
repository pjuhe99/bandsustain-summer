import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { getRandomMemory } from "@/lib/memories";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const exclude = (sp.get("exclude") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  const pool = getPool();
  const memory = await getRandomMemory(pool, exclude);
  return NextResponse.json({ memory });
}
