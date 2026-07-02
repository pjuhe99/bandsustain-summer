import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { loadCreds } from "@/lib/creds";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const rel = normalize(path.join("/"));
  if (rel.startsWith("..") || rel.includes("../") || !rel.endsWith(".webp")) return new NextResponse(null, { status: 404 });
  try {
    const buf = await readFile(join(loadCreds().UPLOAD_DIR, rel));
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch { return new NextResponse(null, { status: 404 }); }
}
