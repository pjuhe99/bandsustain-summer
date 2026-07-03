"use client";

import { useCallback, useEffect, useState } from "react";
import { MATERIALS, EMOTION_LABELS, type Emotion } from "@/lib/constants";

type AdminMemoryRow = {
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

type FilterBlockRow = {
  id: number;
  content: string;
  nickname: string;
  matched_rule: string;
  created_at: string;
};

type StatusFilter = "hidden" | "public" | "deleted" | "all";

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "hidden", label: "검토 대기" },
  { value: "public", label: "공개" },
  { value: "deleted", label: "삭제" },
  { value: "all", label: "전체" },
];

const STATUS_LABELS: Record<string, string> = { hidden: "비노출", public: "공개", deleted: "삭제됨" };

export default function MemoriesAdmin() {
  const [status, setStatus] = useState<StatusFilter>("hidden");
  const [year, setYear] = useState("");
  const [nickname, setNickname] = useState("");
  const [content, setContent] = useState("");
  const [material, setMaterial] = useState("");

  const [memories, setMemories] = useState<AdminMemoryRow[]>([]);
  const [filterBlocks, setFilterBlocks] = useState<FilterBlockRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async (params: { status: StatusFilter; year: string; nickname: string; content: string; material: string }) => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const sp = new URLSearchParams({ status: params.status });
      if (params.year) sp.set("year", params.year);
      if (params.nickname) sp.set("nickname", params.nickname);
      if (params.content) sp.set("content", params.content);
      if (params.material) sp.set("material", params.material);

      const res = await fetch(`/api/admin/memories?${sp.toString()}`);
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { memories: AdminMemoryRow[]; has_more: boolean; filter_blocks: FilterBlockRow[] };
      setMemories(data.memories);
      setHasMore(data.has_more);
      setFilterBlocks(data.filter_blocks);
    } catch {
      setError("목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function loadMore() {
    if (memories.length === 0 || loadingMore) return;
    setLoadingMore(true);
    setActionError(null);
    try {
      const sp = new URLSearchParams({ status, before_id: String(memories[memories.length - 1].id) });
      if (year) sp.set("year", year);
      if (nickname) sp.set("nickname", nickname);
      if (content) sp.set("content", content);
      if (material) sp.set("material", material);

      const res = await fetch(`/api/admin/memories?${sp.toString()}`);
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { memories: AdminMemoryRow[]; has_more: boolean };
      setMemories((prev) => [...prev, ...data.memories]);
      setHasMore(data.has_more);
    } catch {
      setError("더 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    load({ status, year, nickname, content, material });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    load({ status, year, nickname, content, material });
  }

  async function handleAction(id: number, action: "republish" | "delete") {
    if (action === "delete" && !confirm("정말 삭제할까요? 삭제된 게시물은 되돌릴 수 없어요.")) return;
    if (action === "republish" && !confirm("이 게시물을 다시 공개할까요? 이전 신고 기록은 이번 재노출과 분리돼요.")) return;

    setActionError(null);
    try {
      const res = await fetch(`/api/admin/memories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("failed");
      await load({ status, year, nickname, content, material });
    } catch {
      setActionError("처리하지 못했어요. 잠시 후 다시 시도해주세요.");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setStatus(t.value)}
            className={`rounded-full px-4 py-2 text-sm transition ${
              status === t.value ? "bg-sky text-white font-semibold" : "bg-sky-wash text-ink-soft"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap gap-3 rounded-2xl bg-sky-wash px-4 py-4">
        <input
          aria-label="연도"
          placeholder="연도 (예: 2005)"
          inputMode="numeric"
          maxLength={4}
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
          className="w-32 rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
        />
        <input
          aria-label="닉네임"
          placeholder="닉네임"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          className="w-36 rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
        />
        <input
          aria-label="문구"
          placeholder="본문 문구"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-48 rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
        />
        <select
          aria-label="소재 태그"
          value={material}
          onChange={(e) => setMaterial(e.target.value)}
          className="rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
        >
          <option value="">소재 전체</option>
          {MATERIALS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-full bg-sky px-5 py-2 text-sm font-semibold text-white hover:bg-sky-deep">
          검색
        </button>
      </form>

      {error && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{error}</p>}
      {actionError && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{actionError}</p>}

      <div className="flex flex-col gap-3">
        {loading && <p className="text-sm text-ink-soft">불러오는 중…</p>}
        {!loading && memories.length === 0 && <p className="text-sm text-ink-soft">해당하는 게시물이 없어요.</p>}
        {memories.map((m) => (
          <div key={m.id} className="rounded-2xl border border-line px-4 py-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
              <span className="font-semibold text-ink">{m.year}년</span>
              <span>{m.nickname}</span>
              <span className="rounded-full bg-sky-wash px-2 py-0.5 text-sky-deep">{STATUS_LABELS[m.status] ?? m.status}</span>
              <span>{EMOTION_LABELS[m.emotion as Emotion] ?? m.emotion}</span>
              <span>신고 {m.report_count}건 (cycle {m.report_cycle})</span>
              <span>{m.created_at}</span>
            </div>
            <p className="mt-2 text-sm text-ink">{m.content}</p>
            {m.material_tags.length > 0 && (
              <p className="mt-1 text-xs text-ink-soft">{m.material_tags.join(", ")}</p>
            )}
            <div className="mt-3 flex gap-2">
              {m.status === "hidden" && (
                <button
                  type="button"
                  onClick={() => handleAction(m.id, "republish")}
                  className="rounded-full bg-sky px-4 py-2 text-xs font-medium text-white hover:bg-sky-deep"
                >
                  재노출
                </button>
              )}
              {m.status !== "deleted" && (
                <button
                  type="button"
                  onClick={() => handleAction(m.id, "delete")}
                  className="rounded-full border border-melon px-4 py-2 text-xs font-medium text-melon hover:bg-melon/10"
                >
                  삭제
                </button>
              )}
            </div>
          </div>
        ))}
        {hasMore && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-full border border-line px-5 py-2 text-sm font-semibold text-sky-deep hover:bg-sky-wash disabled:opacity-60"
          >
            {loadingMore ? "불러오는 중…" : "더 보기"}
          </button>
        )}
      </div>

      <div>
        <h2 className="text-sm font-bold text-ink">차단 기록 (최근 100건)</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-sky-wash text-ink-soft">
              <tr>
                <th className="px-3 py-2">시각</th>
                <th className="px-3 py-2">닉네임</th>
                <th className="px-3 py-2">본문</th>
                <th className="px-3 py-2">차단 규칙</th>
              </tr>
            </thead>
            <tbody>
              {filterBlocks.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-ink-soft">
                    차단 기록이 없어요.
                  </td>
                </tr>
              )}
              {filterBlocks.map((f) => (
                <tr key={f.id} className="border-t border-line">
                  <td className="px-3 py-2 text-ink-soft">{f.created_at}</td>
                  <td className="px-3 py-2 text-ink">{f.nickname}</td>
                  <td className="px-3 py-2 text-ink">{f.content}</td>
                  <td className="px-3 py-2 text-ink-soft">{f.matched_rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
