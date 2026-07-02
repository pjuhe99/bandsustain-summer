// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";
import type { Category } from "./constants";

export async function createQuestion(
  pool: mysql.Pool,
  input: { category: Category; text: string; material_tags: string[] }
): Promise<number> {
  const [res] = await pool.query("INSERT INTO questions (category, text, material_tags, is_active) VALUES (?,?,?,1)", [
    input.category,
    input.text,
    JSON.stringify(input.material_tags),
  ]);
  return (res as mysql.ResultSetHeader).insertId;
}

export type QuestionPatch = {
  category?: Category;
  text?: string;
  material_tags?: string[];
  is_active?: boolean;
};

// 질문은 삭제하지 않는다(question_id 참조 보존) — is_active로만 노출 여부를 제어한다.
export async function updateQuestion(pool: mysql.Pool, id: number, patch: QuestionPatch): Promise<boolean> {
  const fields: string[] = [];
  const params: unknown[] = [];
  if (patch.category !== undefined) {
    fields.push("category = ?");
    params.push(patch.category);
  }
  if (patch.text !== undefined) {
    fields.push("text = ?");
    params.push(patch.text);
  }
  if (patch.material_tags !== undefined) {
    fields.push("material_tags = ?");
    params.push(JSON.stringify(patch.material_tags));
  }
  if (patch.is_active !== undefined) {
    fields.push("is_active = ?");
    params.push(patch.is_active ? 1 : 0);
  }
  if (fields.length === 0) return false;
  params.push(id);
  const [res] = await pool.query(`UPDATE questions SET ${fields.join(", ")} WHERE id = ?`, params);
  return (res as mysql.ResultSetHeader).affectedRows > 0;
}
