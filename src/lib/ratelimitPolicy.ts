// 서버 전용이지만 next/server만 의존하므로 tsx 테스트에서도 안전하게 import 가능.
import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "./iphash";
import { rateLimit } from "./ratelimit";

// 엔드포인트별 창당 허용치. 정상 사용자는 넘기 어렵고, 스크립트 도배는 막는 선.
export const LIMITS = {
  create: { limit: 20, windowMs: 60_000 }, // 작성
  event: { limit: 120, windowMs: 60_000 }, // start 이벤트
  draw: { limit: 120, windowMs: 60_000 }, // 질문 뽑기
  react: { limit: 60, windowMs: 60_000 },
  report: { limit: 20, windowMs: 60_000 },
  manage: { limit: 40, windowMs: 60_000 }, // 관리 링크 수정/삭제
  adminLogin: { limit: 10, windowMs: 10 * 60_000 }, // IP별
  adminLoginGlobal: { limit: 100, windowMs: 10 * 60_000 }, // 전역(분산 시도 상한)
} as const;

function tooMany(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "rate_limited", message: "요청이 너무 많아요. 잠시 후 다시 시도해주세요." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

// 통과하면 null, 초과하면 429 응답을 반환한다. 라우트에서 `const limited = enforce(...); if (limited) return limited;`.
export function enforceRateLimit(req: NextRequest, bucket: keyof typeof LIMITS): NextResponse | null {
  const { limit, windowMs } = LIMITS[bucket];
  const ip = getClientIp(req);
  const r = rateLimit(`${bucket}:${ip}`, limit, windowMs);
  return r.ok ? null : tooMany(r.retryAfterSec);
}

// 전역(키 고정) 제한. 관리자 로그인처럼 분산 무차별 대입을 캡하는 데 사용.
export function enforceGlobalRateLimit(bucket: keyof typeof LIMITS): NextResponse | null {
  const { limit, windowMs } = LIMITS[bucket];
  const r = rateLimit(`${bucket}:__global__`, limit, windowMs);
  return r.ok ? null : tooMany(r.retryAfterSec);
}
