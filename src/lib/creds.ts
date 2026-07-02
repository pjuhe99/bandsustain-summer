// 서버 전용: DB 자격증명 파일을 읽는다. 클라이언트 번들에 포함하지 말 것.
// db.ts가 tsx 테스트에서 직접 import되므로 "server-only" 마커는 쓰지 않는다
// (server-only는 react-server 조건 밖에서 항상 throw하여 tsx 테스트가 깨진다).
import { readFileSync } from "node:fs";

const DEFAULT_PATH = "/var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials";

export function loadCreds(): Record<string, string> {
  const path = process.env.DB_CREDENTIALS_PATH ?? DEFAULT_PATH;
  const raw = readFileSync(path, "utf8");
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

export function requireCred(key: string): string {
  const c = loadCreds();
  const v = c[key];
  if (!v) throw new Error(`Missing credential: ${key}`);
  return v;
}
