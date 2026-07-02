import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { memoryInputSchema } from "@/lib/validation";
import { runContentFilter } from "@/lib/filter";
import { processAndSavePhoto, PhotoError } from "@/lib/photos";
import { createMemory } from "@/lib/memories";
import { loadCreds } from "@/lib/creds";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "invalid", message: "잘못된 요청이에요." }, { status: 400 });

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return NextResponse.json({ error: "invalid", message: "잘못된 요청이에요." }, { status: 400 });
  }
  const parsed = memoryInputSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", message: parsed.error.issues[0]?.message ?? "입력을 확인해주세요." },
      { status: 400 }
    );
  }
  const input = parsed.data;
  const pool = getPool();

  const filtered = runContentFilter(input.content, input.nickname);
  if (!filtered.ok) {
    await pool.query("INSERT INTO filter_blocks (content, nickname, matched_rule) VALUES (?,?,?)", [
      input.content.slice(0, 200),
      input.nickname,
      filtered.rule,
    ]);
    return NextResponse.json({ error: "filtered", rule: filtered.rule, message: filtered.message }, { status: 409 });
  }

  let photoRelPath: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    try {
      const buf = Buffer.from(await photo.arrayBuffer());
      photoRelPath = (await processAndSavePhoto(buf, loadCreds().UPLOAD_DIR)).relPath;
    } catch (e) {
      const code = e instanceof PhotoError ? e.code : "invalid";
      return NextResponse.json({ error: "photo", code }, { status: 422 });
    }
  }

  const result = await createMemory(pool, input, photoRelPath);
  if (!result.duplicated) {
    await pool.query("INSERT INTO question_events (question_id, event) VALUES (?, 'complete')", [input.question_id]);
  }
  return NextResponse.json({ id: result.id, manage_token: result.manage_token, year: result.year }, { status: 201 });
}
