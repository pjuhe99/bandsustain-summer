import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { requireAdmin } from "@/lib/adminSession";
import { getQuestionMetrics } from "@/lib/stats";
import { createQuestion } from "@/lib/adminQuestions";
import { questionInputSchema } from "@/lib/validation";

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const questions = await getQuestionMetrics(getPool());
  return NextResponse.json({ questions });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = questionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", message: parsed.error.issues[0]?.message ?? "입력을 확인해주세요." },
      { status: 400 }
    );
  }

  const id = await createQuestion(getPool(), parsed.data);
  return NextResponse.json({ id }, { status: 201 });
}
