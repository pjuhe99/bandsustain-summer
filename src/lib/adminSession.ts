// 서버 전용: next/headers를 사용하므로 서버 컴포넌트/라우트 핸들러에서만 import한다.
import { cookies } from "next/headers";
import { verifySessionToken } from "./adminAuth";
import { requireCred } from "./creds";

export const ADMIN_COOKIE = "summer_admin";

export async function requireAdmin(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  return verifySessionToken(token, requireCred("ADMIN_SESSION_SECRET"));
}
