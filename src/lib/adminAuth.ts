// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 7 * 24 * 3600 * 1000;
const sign = (exp: string, secret: string) => createHmac("sha256", secret).update(exp).digest("hex");

export function createSessionToken(secret: string, now: number = Date.now()): string {
  const exp = String(now + TTL_MS);
  return `${exp}.${sign(exp, secret)}`;
}

export function verifySessionToken(token: string, secret: string, now: number = Date.now()): boolean {
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < now) return false;
  const expect = Buffer.from(sign(exp, secret));
  const got = Buffer.from(mac);
  return expect.length === got.length && timingSafeEqual(expect, got);
}
