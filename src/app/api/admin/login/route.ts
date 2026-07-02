import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireCred } from "@/lib/creds";
import { createSessionToken } from "@/lib/adminAuth";
import { ADMIN_COOKIE } from "@/lib/adminSession";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  const hash = requireCred("ADMIN_PASSWORD_HASH");
  const ok = password.length > 0 && (await bcrypt.compare(password, hash));
  if (!ok) {
    // 타이밍/무차별 대입 완화를 위한 고정 지연.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: "invalid" }, { status: 401 });
  }

  const token = createSessionToken(requireCred("ADMIN_SESSION_SECRET"));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 3600,
  });
  return res;
}
