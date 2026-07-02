// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";

export async function reportMemory(
  pool: mysql.Pool,
  memoryId: number,
  ipHash: string
): Promise<"reported" | "duplicate" | "hidden" | "not_found"> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query("SELECT status, report_cycle FROM memories WHERE id = ? FOR UPDATE", [memoryId]);
    const m = (rows as { status: string; report_cycle: number }[])[0];
    if (!m || m.status !== "public") {
      await conn.rollback();
      return "not_found" as const;
    }
    const [ins] = await conn.query("INSERT IGNORE INTO reports (memory_id, ip_hash, cycle) VALUES (?,?,?)", [
      memoryId,
      ipHash,
      m.report_cycle,
    ]);
    if ((ins as mysql.ResultSetHeader).affectedRows === 0) {
      await conn.rollback();
      return "duplicate" as const;
    }
    const [cnt] = await conn.query("SELECT COUNT(*) c FROM reports WHERE memory_id = ? AND cycle = ?", [
      memoryId,
      m.report_cycle,
    ]);
    let result: "reported" | "hidden" = "reported";
    if ((cnt as { c: number }[])[0].c >= 3) {
      await conn.query("UPDATE memories SET status = 'hidden' WHERE id = ?", [memoryId]);
      result = "hidden";
    }
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
