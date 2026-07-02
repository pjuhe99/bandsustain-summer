import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { requireAdmin } from "@/lib/adminSession";
import { searchAdminMemories, listRecentFilterBlocks, type AdminStatusFilter } from "@/lib/adminMemories";
import { MATERIALS } from "@/lib/constants";

const STATUS_VALUES: AdminStatusFilter[] = ["hidden", "public", "deleted", "all"];

export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const pool = getPool();

  const yearParam = sp.get("year");
  let year: number | null = null;
  if (yearParam) {
    if (!/^\d{4}$/.test(yearParam)) return NextResponse.json({ error: "invalid", message: "잘못된 연도예요." }, { status: 400 });
    year = Number(yearParam);
  }

  const nickname = sp.get("nickname") ?? "";
  const content = sp.get("content") ?? "";

  const materialParam = sp.get("material") ?? "";
  if (materialParam && !(MATERIALS as readonly string[]).includes(materialParam)) {
    return NextResponse.json({ error: "invalid", message: "잘못된 소재예요." }, { status: 400 });
  }

  const statusParam = (sp.get("status") ?? "hidden") as AdminStatusFilter;
  if (!STATUS_VALUES.includes(statusParam)) {
    return NextResponse.json({ error: "invalid", message: "잘못된 상태예요." }, { status: 400 });
  }

  const rows = await searchAdminMemories(pool, {
    year,
    nickname,
    content,
    material: materialParam,
    status: statusParam,
  });
  const filterBlocks = await listRecentFilterBlocks(pool, 100);

  return NextResponse.json({ memories: rows, filter_blocks: filterBlocks });
}
