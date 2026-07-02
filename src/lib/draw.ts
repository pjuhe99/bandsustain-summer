import type { Category } from "./constants";

export type DrawCandidate = { id: number; category: Category; text: string; material_tags: string[] };

export function pickQuestion(
  candidates: DrawCandidate[],
  excludeIds: number[],
  lastCategory: Category | null,
  rng: () => number = Math.random
): DrawCandidate | null {
  const seen = new Set(excludeIds);
  let pool = candidates.filter((c) => !seen.has(c.id));
  if (pool.length === 0) return null;
  if (lastCategory) {
    const other = pool.filter((c) => c.category !== lastCategory);
    if (other.length > 0) pool = other;
  }
  return pool[Math.floor(rng() * pool.length)] ?? null;
}
