// 서버 전용: MariaDB 커넥션 풀. 클라이언트 번들에 포함하지 말 것.
// tsx 테스트(tests/db.test.ts)가 이 파일을 직접 import하므로 "server-only" 마커는
// 쓰지 않는다 (server-only는 react-server 조건 밖에서 항상 throw하여 테스트가 깨진다).
import mysql from "mysql2/promise";
import { loadCreds } from "./creds";

function createPool(): mysql.Pool {
  const c = loadCreds();
  return mysql.createPool({
    host: c.DB_HOST,
    user: c.DB_USER,
    password: c.DB_PASS,
    database: process.env.SUMMER_DB_NAME ?? c.DB_NAME,
    connectionLimit: 5,
    waitForConnections: true,
    charset: "utf8mb4",
  });
}

const g = globalThis as unknown as { __summer_pool?: mysql.Pool };
export function getPool(): mysql.Pool {
  return g.__summer_pool ?? (g.__summer_pool = createPool());
}
