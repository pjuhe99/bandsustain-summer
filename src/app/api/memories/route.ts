import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { memoryInputSchema } from "@/lib/validation";
import { runContentFilter } from "@/lib/filter";
import { processAndSavePhoto, deletePhoto, PhotoError, MAX_PHOTO_BYTES } from "@/lib/photos";
import { createMemory } from "@/lib/memories";
import { loadCreds } from "@/lib/creds";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

// 사진(최대 10MB) + payload/멀티파트 오버헤드를 감안한 요청 본문 상한.
const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 1024 * 1024;

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "create");
  if (limited) return limited;

  // 본문을 파싱(버퍼링)하기 전에 Content-Length로 과대 요청을 먼저 차단한다.
  const declaredLen = Number(req.headers.get("content-length"));
  if (Number.isFinite(declaredLen) && declaredLen > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "too_large", message: "요청이 너무 커요." }, { status: 413 });
  }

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

  // 존재하지 않거나 비활성인 질문으로의 작성을 사진 처리 전에 차단한다.
  // (FK 위반 500과 orphan 사진 생성을 함께 방지한다.)
  const [qrows] = await pool.query("SELECT is_active FROM questions WHERE id = ?", [input.question_id]);
  const question = (qrows as { is_active: number }[])[0];
  if (!question) {
    return NextResponse.json({ error: "not_found", message: "질문을 찾을 수 없어요." }, { status: 404 });
  }
  if (!question.is_active) {
    return NextResponse.json({ error: "inactive", message: "지금은 답할 수 없는 질문이에요." }, { status: 400 });
  }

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
  if (result.duplicated) {
    // 같은 client_key 재제출은 멱등 성공(201)으로 최초 추억을 그대로 돌려준다.
    // 이번 요청에 사진이 붙었다면 저장돼 있지만 참조되지 않으므로 정리한다.
    if (photoRelPath) await deletePhoto(photoRelPath, loadCreds().UPLOAD_DIR);
    return NextResponse.json(
      { id: result.id, manage_token: result.manage_token, year: result.year, duplicated: true },
      { status: 201 }
    );
  }

  await pool.query("INSERT INTO question_events (question_id, event) VALUES (?, 'complete')", [input.question_id]);
  return NextResponse.json({ id: result.id, manage_token: result.manage_token, year: result.year }, { status: 201 });
}
