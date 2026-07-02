import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { requireAdmin } from "@/lib/adminSession";
import { republishMemory, deleteMemoryAdmin } from "@/lib/adminMemories";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const memoryId = Number(id);
  if (!Number.isInteger(memoryId) || memoryId <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "republish" && action !== "delete") {
    return NextResponse.json({ error: "invalid", message: "잘못된 action이에요." }, { status: 400 });
  }

  const pool = getPool();
  const ok = action === "republish" ? await republishMemory(pool, memoryId) : await deleteMemoryAdmin(pool, memoryId);
  if (!ok) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
