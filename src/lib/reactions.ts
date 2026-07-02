// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";
import { EMOJIS, type EmojiKey } from "./constants";

export async function react(
  pool: mysql.Pool,
  memoryId: number,
  emoji: EmojiKey,
  ipHash: string
): Promise<Record<EmojiKey, number>> {
  await pool.query(
    "INSERT INTO reactions (memory_id, emoji, ip_hash) VALUES (?,?,?) ON DUPLICATE KEY UPDATE emoji = VALUES(emoji)",
    [memoryId, emoji, ipHash]
  );
  const [rows] = await pool.query("SELECT emoji, COUNT(*) c FROM reactions WHERE memory_id = ? GROUP BY emoji", [
    memoryId,
  ]);
  const counts = Object.fromEntries(EMOJIS.map((e) => [e, 0])) as Record<EmojiKey, number>;
  for (const r of rows as { emoji: EmojiKey; c: number }[]) counts[r.emoji] = Number(r.c);
  return counts;
}
