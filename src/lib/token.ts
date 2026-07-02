// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import { randomBytes } from "node:crypto";

export function newManageToken(): string {
  return randomBytes(32).toString("base64url");
}
