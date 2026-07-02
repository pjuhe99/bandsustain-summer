// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { createHmac } from "node:crypto";

export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}

// 이 앱은 Apache 리버스 프록시(ProxyPass) 뒤에서 동작한다. Apache는 클라이언트가
// 보낸 X-Forwarded-For 값 뒤에 실제 클라이언트 IP를 append하므로, 신뢰할 수 있는
// 값은 "마지막" 값이다. 첫 값은 클라이언트가 임의로 위조할 수 있어(스푸핑) IP 기반
// 제한(반응 1개/신고 3건)을 무제한으로 우회할 수 있으므로 사용하지 않는다.
export function getClientIp(req: { headers: Headers }): string {
  const xff = req.headers.get("x-forwarded-for");
  const parts = xff?.split(",") ?? [];
  return (parts[parts.length - 1] ?? "").trim() || "0.0.0.0";
}
