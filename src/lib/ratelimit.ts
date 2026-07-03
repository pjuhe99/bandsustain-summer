// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
//
// 프로세스 인메모리 고정 창(fixed-window) 레이트리밋. 운영은 PM2 fork 단일 프로세스
// (next start -H 127.0.0.1 -p 3102)라 모듈 상태가 모든 라우트 핸들러에서 공유된다.
// 프로세스 재시작 시 카운터가 리셋되지만, 도배/무차별 대입을 실용적으로 억제하는 데는
// 충분하다. 분산/영속 제한이 필요해지면 DB나 Redis 백엔드로 교체한다.

export type Bucket = { count: number; resetAt: number };
export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

const globalStore = new Map<string, Bucket>();
// 키가 무한정 쌓이지 않도록, 스토어가 커지면 만료된 버킷을 청소한다.
const SWEEP_THRESHOLD = 5000;

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
  store: Map<string, Bucket> = globalStore
): RateLimitResult {
  if (store.size > SWEEP_THRESHOLD) {
    for (const [k, b] of store) if (now >= b.resetAt) store.delete(k);
  }
  const b = store.get(key);
  if (!b || now >= b.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  if (b.count >= limit) {
    return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
  }
  b.count += 1;
  return { ok: true, remaining: limit - b.count, retryAfterSec: 0 };
}

// 테스트에서 프로세스 공유 스토어를 비우기 위한 헬퍼.
export function __resetRateLimits(): void {
  globalStore.clear();
}
