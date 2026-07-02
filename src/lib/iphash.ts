// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { createHmac } from "node:crypto";

export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}

export function getClientIp(req: { headers: Headers }): string {
  const xff = req.headers.get("x-forwarded-for");
  return (xff?.split(",")[0] ?? "").trim() || "0.0.0.0";
}
