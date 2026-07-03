import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { react } from "@/lib/reactions";
import { EMOJIS } from "@/lib/constants";
import { getClientIp, hashIp } from "@/lib/iphash";
import { requireCred } from "@/lib/creds";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

const bodySchema = z.object({ emoji: z.enum(EMOJIS) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = enforceRateLimit(req, "react");
  if (limited) return limited;

  const { id } = await params;
  const memoryId = Number(id);
  if (!Number.isInteger(memoryId) || memoryId <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const pool = getPool();
  const [rows] = await pool.query("SELECT status FROM memories WHERE id = ?", [memoryId]);
  const memory = (rows as { status: string }[])[0];
  if (!memory || memory.status !== "public") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const ipHash = hashIp(getClientIp(req), requireCred("IP_HASH_SECRET"));
  const reactions = await react(pool, memoryId, parsed.data.emoji, ipHash);
  return NextResponse.json({ reactions });
}
