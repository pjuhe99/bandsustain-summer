"use client";

import { useState } from "react";
import MemoryCard from "@/components/MemoryCard";
import type { PublicMemory } from "@/lib/memories";

export default function LoadMoreList({
  initial,
  hasMoreInitial,
  query,
}: {
  initial: PublicMemory[];
  hasMoreInitial: boolean;
  query: Record<string, string>;
}) {
  const [items, setItems] = useState(initial);
  const [hasMore, setHasMore] = useState(hasMoreInitial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function loadMore() {
    if (items.length === 0) return;
    setLoading(true);
    setError(false);
    try {
      const beforeId = items[items.length - 1].id;
      const params = new URLSearchParams({ ...query, before_id: String(beforeId) });
      const res = await fetch(`/api/memories/list?${params.toString()}`);
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { memories: PublicMemory[]; has_more: boolean };
      setItems((prev) => [...prev, ...data.memories]);
      setHasMore(data.has_more);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((m) => (
        <MemoryCard key={m.id} memory={m} showActions />
      ))}
      {hasMore && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loading}
          className="rounded-full border border-line px-5 py-3 text-center text-sm font-semibold text-sky-deep transition hover:bg-sky-wash disabled:opacity-60"
        >
          {loading ? "불러오는 중..." : "더 보기"}
        </button>
      )}
      {error && <p className="text-center text-xs text-melon">불러오지 못했어요. 다시 시도해주세요.</p>}
    </div>
  );
}
