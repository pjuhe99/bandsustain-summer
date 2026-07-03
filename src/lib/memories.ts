// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";
import { newManageToken } from "./token";
import type { MemoryInput } from "./validation";
import { EMOJIS, type EmojiKey } from "./constants";

export type PublicMemory = {
  id: number;
  year: number;
  content: string;
  nickname: string;
  emotion: string;
  photo_path: string | null;
  question_text: string;
  material_tags: string[];
  reactions: Record<EmojiKey, number>;
  created_at: string;
  status?: string;
};

const SELECT_PUBLIC = `
  SELECT m.id, m.year, m.content, m.nickname, m.emotion, m.photo_path, m.status, m.created_at,
         q.text AS question_text, q.material_tags,
         COALESCE(SUM(r.emoji='sun'),0) sun, COALESCE(SUM(r.emoji='wave'),0) wave,
         COALESCE(SUM(r.emoji='heart'),0) heart, COALESCE(SUM(r.emoji='sparkle'),0) sparkle
  FROM memories m JOIN questions q ON q.id = m.question_id
  LEFT JOIN reactions r ON r.memory_id = m.id`;

function toPublic(row: Record<string, unknown>): PublicMemory {
  return {
    id: row.id as number,
    year: row.year as number,
    content: row.content as string,
    nickname: row.nickname as string,
    emotion: row.emotion as string,
    photo_path: row.photo_path as string | null,
    question_text: row.question_text as string,
    material_tags: typeof row.material_tags === "string" ? JSON.parse(row.material_tags) : (row.material_tags as string[]),
    reactions: Object.fromEntries(EMOJIS.map((e) => [e, Number(row[e])])) as Record<EmojiKey, number>,
    created_at: String(row.created_at),
    status: row.status as string,
  };
}

export async function createMemory(
  pool: mysql.Pool,
  input: MemoryInput,
  photoRelPath: string | null
): Promise<{ id: number; manage_token: string; year: number; duplicated: boolean }> {
  const manage_token = newManageToken();
  try {
    const [res] = await pool.query(
      "INSERT INTO memories (question_id, year, content, nickname, emotion, photo_path, manage_token, client_key) VALUES (?,?,?,?,?,?,?,?)",
      [input.question_id, input.year, input.content, input.nickname, input.emotion, photoRelPath, manage_token, input.client_key]
    );
    return { id: (res as mysql.ResultSetHeader).insertId, manage_token, year: input.year, duplicated: false };
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") {
      const [rows] = await pool.query("SELECT id, manage_token, year FROM memories WHERE client_key = ?", [input.client_key]);
      const r = (rows as { id: number; manage_token: string; year: number }[])[0];
      if (r) return { ...r, duplicated: true };
    }
    throw e;
  }
}

export async function getMemoryByToken(pool: mysql.Pool, token: string): Promise<PublicMemory | null> {
  const [rows] = await pool.query(`${SELECT_PUBLIC} WHERE m.manage_token = ? GROUP BY m.id`, [token]);
  const arr = rows as Record<string, unknown>[];
  return arr[0] ? toPublic(arr[0]) : null;
}

export async function updateMemoryByToken(
  pool: mysql.Pool,
  token: string,
  patch: { year: number; content: string; nickname: string; emotion: string; photoRelPath?: string | null }
): Promise<boolean> {
  const [rows] = await pool.query("SELECT status FROM memories WHERE manage_token = ?", [token]);
  const row = (rows as { status: string }[])[0];
  if (!row) return false;
  if (row.status === "deleted") return false;

  const fields = ["year = ?", "content = ?", "nickname = ?", "emotion = ?"];
  const params: unknown[] = [patch.year, patch.content, patch.nickname, patch.emotion];
  if (patch.photoRelPath !== undefined) {
    fields.push("photo_path = ?");
    params.push(patch.photoRelPath);
  }
  params.push(token);
  const [res] = await pool.query(`UPDATE memories SET ${fields.join(", ")} WHERE manage_token = ?`, params);
  return (res as mysql.ResultSetHeader).affectedRows > 0;
}

export async function deleteMemoryByToken(pool: mysql.Pool, token: string): Promise<boolean> {
  const [res] = await pool.query("UPDATE memories SET status = 'deleted' WHERE manage_token = ? AND status != 'deleted'", [token]);
  return (res as mysql.ResultSetHeader).affectedRows > 0;
}

export async function listByYear(
  pool: mysql.Pool,
  year: number,
  opts: { limit: number; beforeId?: number }
): Promise<PublicMemory[]> {
  const limit = Math.max(1, Number(opts.limit) || 20);
  const params: unknown[] = [year];
  let sql = `${SELECT_PUBLIC} WHERE m.status='public' AND m.year = ?`;
  if (opts.beforeId != null) {
    sql += " AND m.id < ?";
    params.push(opts.beforeId);
  }
  sql += ` GROUP BY m.id ORDER BY m.id DESC LIMIT ${limit}`;
  const [rows] = await pool.query(sql, params);
  return (rows as Record<string, unknown>[]).map(toPublic);
}

export async function listFiltered(
  pool: mysql.Pool,
  opts: { year?: number; emotion?: string; material?: string; limit: number; beforeId?: number }
): Promise<PublicMemory[]> {
  const limit = Math.max(1, Number(opts.limit) || 20);
  const params: unknown[] = [];
  let sql = `${SELECT_PUBLIC} WHERE m.status='public'`;
  if (opts.year != null) {
    sql += " AND m.year = ?";
    params.push(opts.year);
  }
  if (opts.emotion) {
    sql += " AND m.emotion = ?";
    params.push(opts.emotion);
  }
  if (opts.material) {
    sql += " AND JSON_CONTAINS(q.material_tags, JSON_QUOTE(?))";
    params.push(opts.material);
  }
  if (opts.beforeId != null) {
    sql += " AND m.id < ?";
    params.push(opts.beforeId);
  }
  sql += ` GROUP BY m.id ORDER BY m.id DESC LIMIT ${limit}`;
  const [rows] = await pool.query(sql, params);
  return (rows as Record<string, unknown>[]).map(toPublic);
}

export async function getRandomMemory(pool: mysql.Pool, excludeIds: number[]): Promise<PublicMemory | null> {
  const params: unknown[] = [];
  let sql = `${SELECT_PUBLIC} WHERE m.status='public'`;
  const ids = excludeIds.filter((n) => Number.isInteger(n));
  if (ids.length > 0) {
    sql += ` AND m.id NOT IN (${ids.map(() => "?").join(",")})`;
    params.push(...ids);
  }
  sql += " GROUP BY m.id ORDER BY RAND() LIMIT 1";
  const [rows] = await pool.query(sql, params);
  const arr = rows as Record<string, unknown>[];
  return arr[0] ? toPublic(arr[0]) : null;
}

export async function listYearCounts(pool: mysql.Pool): Promise<{ year: number; cnt: number }[]> {
  const [rows] = await pool.query(
    "SELECT year, COUNT(*) cnt FROM memories WHERE status='public' GROUP BY year ORDER BY year"
  );
  return (rows as { year: number; cnt: number }[]).map((r) => ({ year: Number(r.year), cnt: Number(r.cnt) }));
}
