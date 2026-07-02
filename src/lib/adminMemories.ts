// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";

export type AdminStatusFilter = "hidden" | "public" | "deleted" | "all";

export type AdminMemoryRow = {
  id: number;
  year: number;
  content: string;
  nickname: string;
  emotion: string;
  status: string;
  report_cycle: number;
  report_count: number;
  material_tags: string[];
  created_at: string;
};

export type AdminSearchFilters = {
  year: number | null;
  nickname: string;
  content: string;
  material: string;
  status: AdminStatusFilter;
};

// db/schema.sql 브리프의 검색 SQL 패턴을 그대로 따른다: `? IS NULL OR ...` / `? = '' OR ...` /
// `? = 'all' OR ...` 형태로 파라미터를 두 번씩(조건 플래그용 + 비교용) 바인딩한다.
const SEARCH_SQL = `
  SELECT m.id, m.year, m.content, m.nickname, m.emotion, m.status, m.report_cycle, m.created_at,
         q.material_tags,
         (SELECT COUNT(*) FROM reports r WHERE r.memory_id = m.id AND r.cycle = m.report_cycle) report_count
  FROM memories m
  JOIN questions q ON q.id = m.question_id
  WHERE (? IS NULL OR m.year = ?)
    AND (? = '' OR m.nickname LIKE CONCAT('%', ?, '%'))
    AND (? = '' OR m.content LIKE CONCAT('%', ?, '%'))
    AND (? = '' OR JSON_CONTAINS(q.material_tags, JSON_QUOTE(?)))
    AND (? = 'all' OR m.status = ?)
  ORDER BY m.id DESC
  LIMIT ?`;

function toRow(row: Record<string, unknown>): AdminMemoryRow {
  return {
    id: row.id as number,
    year: row.year as number,
    content: row.content as string,
    nickname: row.nickname as string,
    emotion: row.emotion as string,
    status: row.status as string,
    report_cycle: row.report_cycle as number,
    report_count: Number(row.report_count),
    material_tags: typeof row.material_tags === "string" ? JSON.parse(row.material_tags) : (row.material_tags as string[]),
    created_at: String(row.created_at),
  };
}

export async function searchAdminMemories(
  pool: mysql.Pool,
  filters: AdminSearchFilters,
  limit = 50
): Promise<AdminMemoryRow[]> {
  const { year, nickname, content, material, status } = filters;
  const params: unknown[] = [
    year,
    year,
    nickname,
    nickname,
    content,
    content,
    material,
    material,
    status,
    status,
    Math.max(1, Math.min(limit, 200)),
  ];
  const [rows] = await pool.query(SEARCH_SQL, params);
  return (rows as Record<string, unknown>[]).map(toRow);
}

export async function republishMemory(pool: mysql.Pool, id: number): Promise<boolean> {
  const [res] = await pool.query(
    "UPDATE memories SET status = 'public', report_cycle = report_cycle + 1 WHERE id = ? AND status = 'hidden'",
    [id]
  );
  return (res as mysql.ResultSetHeader).affectedRows > 0;
}

export async function deleteMemoryAdmin(pool: mysql.Pool, id: number): Promise<boolean> {
  const [res] = await pool.query("UPDATE memories SET status = 'deleted' WHERE id = ? AND status != 'deleted'", [id]);
  return (res as mysql.ResultSetHeader).affectedRows > 0;
}

export type FilterBlockRow = {
  id: number;
  content: string;
  nickname: string;
  matched_rule: string;
  created_at: string;
};

export async function listRecentFilterBlocks(pool: mysql.Pool, limit = 100): Promise<FilterBlockRow[]> {
  const [rows] = await pool.query("SELECT id, content, nickname, matched_rule, created_at FROM filter_blocks ORDER BY id DESC LIMIT ?", [
    Math.max(1, Math.min(limit, 500)),
  ]);
  return (rows as FilterBlockRow[]).map((r) => ({ ...r, created_at: String(r.created_at) }));
}
