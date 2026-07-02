"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import MemoryCard from "@/components/MemoryCard";
import type { PublicMemory } from "@/lib/memories";

const SEEN_KEY = "summer_seen_m";

function readSeen(): number[] {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: number[]) {
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    // 저장 실패는 조용히 무시한다 (프라이빗 브라우징 등).
  }
}

export default function RandomClient() {
  const [memory, setMemory] = useState<PublicMemory | null>(null);
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);

  const fetchRandom = useCallback(async () => {
    setLoading(true);
    try {
      let exclude = readSeen();
      let res = await fetch(`/api/memories/random?exclude=${exclude.join(",")}`);
      let data = (await res.json()) as { memory: PublicMemory | null };

      if (!data.memory && exclude.length > 0) {
        // 소진되면 seen 리셋 후 재호출
        exclude = [];
        writeSeen([]);
        res = await fetch("/api/memories/random?exclude=");
        data = (await res.json()) as { memory: PublicMemory | null };
      }

      if (data.memory) {
        writeSeen([...readSeen(), data.memory.id]);
        setMemory(data.memory);
        setEmpty(false);
      } else {
        setMemory(null);
        setEmpty(true);
      }
    } catch {
      setMemory(null);
      setEmpty(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRandom();
  }, [fetchRandom]);

  if (loading) return <p className="text-center text-sm text-ink-soft">불러오는 중...</p>;
  if (empty || !memory) return <p className="text-center text-sm text-ink-soft">아직 여름 기억이 없어요.</p>;

  return (
    <div className="flex flex-col gap-4">
      <MemoryCard memory={memory} showActions />

      {memory.material_tags.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-ink-soft">이 소재로 탐색하기</span>
          {memory.material_tags.map((tag) => (
            <Link
              key={tag}
              href={`/explore?material=${encodeURIComponent(tag)}`}
              className="rounded-full bg-sky-wash px-3 py-1 text-xs text-sky-deep transition hover:bg-sky hover:text-white"
            >
              #{tag}
            </Link>
          ))}
        </div>
      )}

      <Link
        href={`/year/${memory.year}`}
        className="rounded-full bg-sky px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-sky-deep"
      >
        이 여름으로 가기
      </Link>

      <button
        type="button"
        onClick={() => fetchRandom()}
        className="rounded-full border border-line px-5 py-3 text-center text-sm font-semibold text-sky-deep transition hover:bg-sky-wash"
      >
        다른 추억 보기
      </button>
    </div>
  );
}
