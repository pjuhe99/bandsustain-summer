"use client";

import { useState } from "react";
import { EMOJIS, EMOJI_CHARS, EMOJI_LABELS, type EmojiKey } from "@/lib/constants";

export default function ReactionBar({
  memoryId,
  initialReactions,
}: {
  memoryId: number;
  initialReactions: Record<EmojiKey, number>;
}) {
  const [counts, setCounts] = useState(initialReactions);
  const [selected, setSelected] = useState<EmojiKey | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportMessage, setReportMessage] = useState<string | null>(null);

  async function handleReact(emoji: EmojiKey) {
    const prevCounts = counts;
    const prevSelected = selected;
    if (emoji !== selected) {
      const next = { ...counts };
      if (selected) next[selected] = Math.max(0, next[selected] - 1);
      next[emoji] = next[emoji] + 1;
      setCounts(next);
      setSelected(emoji);
    }
    try {
      const res = await fetch(`/api/memories/${memoryId}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { reactions: Record<EmojiKey, number> };
      setCounts(data.reactions);
    } catch {
      setCounts(prevCounts);
      setSelected(prevSelected);
    }
  }

  async function handleReport() {
    if (reporting) return;
    const ok = window.confirm("이 추억을 신고할까요? 부적절한 게시물 신고에만 사용해주세요.");
    if (!ok) return;
    setReporting(true);
    try {
      const res = await fetch(`/api/memories/${memoryId}/report`, { method: "POST" });
      setReportMessage(res.ok ? "접수되었어요" : "신고를 처리하지 못했어요");
    } catch {
      setReportMessage("신고를 처리하지 못했어요");
    } finally {
      setReporting(false);
      setTimeout(() => setReportMessage(null), 2500);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap gap-1.5">
        {EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            aria-label={EMOJI_LABELS[e]}
            aria-pressed={selected === e}
            onClick={() => handleReact(e)}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm transition ${
              selected === e ? "bg-sky-wash text-sky-deep" : "bg-transparent text-ink-soft hover:bg-sky-wash"
            }`}
          >
            <span aria-hidden="true">{EMOJI_CHARS[e]}</span>
            <span>{counts[e]}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        {reportMessage && <span className="text-xs text-ink-soft">{reportMessage}</span>}
        <button
          type="button"
          onClick={handleReport}
          disabled={reporting}
          className="text-xs text-ink-soft underline decoration-dotted hover:text-melon disabled:opacity-50"
        >
          신고
        </button>
      </div>
    </div>
  );
}
