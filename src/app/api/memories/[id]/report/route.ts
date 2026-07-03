import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { reportMemory } from "@/lib/reports";
import { getClientIp, hashIp } from "@/lib/iphash";
import { requireCred } from "@/lib/creds";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = enforceRateLimit(req, "report");
  if (limited) return limited;

  const { id } = await params;
  const memoryId = Number(id);
  if (!Number.isInteger(memoryId) || memoryId <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const pool = getPool();
  const ipHash = hashIp(getClientIp(req), requireCred("IP_HASH_SECRET"));
  const result = await reportMemory(pool, memoryId, ipHash);
  if (result === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ result });
}
