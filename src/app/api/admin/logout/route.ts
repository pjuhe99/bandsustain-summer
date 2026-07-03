import { NextResponse } from "next/server";
import { ADMIN_COOKIE } from "@/lib/adminSession";

// POST 전용: GET 로그아웃은 외부 페이지가 <img>/링크로 강제 로그아웃(CSRF)시킬 수 있어
// 상태 변경은 POST로만 받는다. 동일 출처 fetch + SameSite=Lax 쿠키로 교차 사이트 호출을 막는다.
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
