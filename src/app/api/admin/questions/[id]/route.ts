import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { requireAdmin } from "@/lib/adminSession";
import { updateQuestion } from "@/lib/adminQuestions";
import { questionPatchSchema } from "@/lib/validation";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const questionId = Number(id);
  if (!Number.isInteger(questionId) || questionId <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = questionPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", message: parsed.error.issues[0]?.message ?? "입력을 확인해주세요." },
      { status: 400 }
    );
  }

  const ok = await updateQuestion(getPool(), questionId, parsed.data);
  if (!ok) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
