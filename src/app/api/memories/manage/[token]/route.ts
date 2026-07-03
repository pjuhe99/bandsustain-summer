import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { memoryManageSchema } from "@/lib/validation";
import { runContentFilter } from "@/lib/filter";
import { processAndSavePhoto, deletePhoto, PhotoError, MAX_PHOTO_BYTES } from "@/lib/photos";
import { getMemoryByToken, updateMemoryByToken, deleteMemoryByToken } from "@/lib/memories";
import { loadCreds } from "@/lib/creds";
import { enforceRateLimit } from "@/lib/ratelimitPolicy";

const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 1024 * 1024;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const limited = enforceRateLimit(req, "manage");
  if (limited) return limited;

  const { token } = await params;
  const pool = getPool();

  const existing = await getMemoryByToken(pool, token);
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (existing.status === "deleted") {
    return NextResponse.json({ error: "deleted", message: "삭제된 추억은 수정할 수 없어요." }, { status: 403 });
  }
  // 신고 누적으로 검토 중(hidden)인 추억은 검토가 끝날 때까지 수정할 수 없다.
  // (삭제는 본인 철회이므로 계속 허용한다.)
  if (existing.status === "hidden") {
    return NextResponse.json(
      { error: "hidden", message: "검토 중인 추억은 수정할 수 없어요. 검토가 끝난 뒤 다시 시도해주세요." },
      { status: 403 }
    );
  }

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
  const parsed = memoryManageSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", message: parsed.error.issues[0]?.message ?? "입력을 확인해주세요." },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const filtered = runContentFilter(input.content, input.nickname);
  if (!filtered.ok) {
    await pool.query("INSERT INTO filter_blocks (content, nickname, matched_rule) VALUES (?,?,?)", [
      input.content.slice(0, 200),
      input.nickname,
      filtered.rule,
    ]);
    return NextResponse.json({ error: "filtered", rule: filtered.rule, message: filtered.message }, { status: 409 });
  }

  let photoRelPath: string | null | undefined = undefined;
  const removePhoto = form.get("remove_photo") === "1";
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    try {
      const buf = Buffer.from(await photo.arrayBuffer());
      photoRelPath = (await processAndSavePhoto(buf, loadCreds().UPLOAD_DIR)).relPath;
    } catch (e) {
      const code = e instanceof PhotoError ? e.code : "invalid";
      return NextResponse.json({ error: "photo", code }, { status: 422 });
    }
  } else if (removePhoto) {
    photoRelPath = null;
  }

  const ok = await updateMemoryByToken(pool, token, { ...input, photoRelPath });
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // 사진을 교체(새 파일)했거나 제거(null)했다면, 참조가 끊긴 이전 webp를 정리한다.
  if (photoRelPath !== undefined && existing.photo_path && existing.photo_path !== photoRelPath) {
    await deletePhoto(existing.photo_path, loadCreds().UPLOAD_DIR);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const limited = enforceRateLimit(req, "manage");
  if (limited) return limited;

  const { token } = await params;
  const pool = getPool();

  const existing = await getMemoryByToken(pool, token);
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (existing.status === "deleted") return NextResponse.json({ ok: true });

  const ok = await deleteMemoryByToken(pool, token);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
