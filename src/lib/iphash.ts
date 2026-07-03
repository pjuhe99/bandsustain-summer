// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { createHmac } from "node:crypto";

export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}

// 이 앱은 Apache 리버스 프록시(ProxyPass) 뒤에서 동작한다. Apache는 클라이언트가
// 보낸 X-Forwarded-For 값 뒤에 실제 클라이언트 IP를 append하므로, 신뢰할 수 있는
// 값은 뒤에서 N번째(신뢰 프록시 홉 수)이다. 첫 값들은 클라이언트가 임의로 위조할 수
// 있어(스푸핑) IP 기반 제한(반응 1개/신고 3건/레이트리밋)을 우회할 수 있으므로 쓰지 않는다.
//
// 현재 아키텍처는 신뢰 홉이 Apache 1개뿐이라 마지막 값 = 실제 클라 IP다. 앞단에
// CDN/ALB(Cloudflare, AWS ALB 등)를 추가하면 홉이 늘어나므로, 그때 TRUSTED_PROXY_HOPS
// 환경변수만 올리면 뒤에서 N번째 값을 취해 위조 방어가 유지된다.
function trustedHops(): number {
  const n = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function getClientIp(req: { headers: Headers }): string {
  const xff = req.headers.get("x-forwarded-for");
  const parts = (xff?.split(",") ?? []).map((p) => p.trim()).filter((p) => p.length > 0);
  if (parts.length === 0) return "0.0.0.0";
  const idx = Math.max(0, parts.length - trustedHops());
  return parts[idx] || "0.0.0.0";
}
