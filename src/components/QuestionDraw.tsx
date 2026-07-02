"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Question = {
  id: number;
  category: string;
  text: string;
  material_tags: string[];
};

const SEEN_KEY = "summer_seen_q";
const LAST_CAT_KEY = "summer_last_cat";
const CURRENT_Q_KEY = "summer_current_q";

function readSeen(): number[] {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function readLastCategory(): string {
  try {
    return sessionStorage.getItem(LAST_CAT_KEY) ?? "";
  } catch {
    return "";
  }
}

export default function QuestionDraw() {
  const router = useRouter();
  const [question, setQuestion] = useState<Question | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [starting, setStarting] = useState(false);

  async function draw(skippedId?: number, resetDeck?: boolean) {
    setLoading(true);
    setError(false);
    if (resetDeck) {
      sessionStorage.removeItem(SEEN_KEY);
      sessionStorage.removeItem(LAST_CAT_KEY);
    }
    try {
      const exclude = readSeen();
      const lastCategory = readLastCategory();
      const params = new URLSearchParams();
      if (exclude.length) params.set("exclude", exclude.join(","));
      if (lastCategory) params.set("last_category", lastCategory);
      if (skippedId) params.set("skipped", String(skippedId));
      const res = await fetch(`/api/questions/draw?${params.toString()}`);
      if (!res.ok) throw new Error("draw failed");
      const data: { question: Question | null; remaining: number } = await res.json();
      if (data.question) {
        const next = Array.from(new Set([...exclude, data.question.id]));
        sessionStorage.setItem(SEEN_KEY, JSON.stringify(next));
        sessionStorage.setItem(LAST_CAT_KEY, data.question.category);
      }
      setQuestion(data.question);
      setRemaining(data.remaining);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleStart() {
    if (!question || starting) return;
    setStarting(true);
    try {
      await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: question.id, event: "start" }),
      });
    } catch {
      // 이벤트 기록 실패는 작성 흐름을 막지 않는다.
    }
    sessionStorage.setItem(CURRENT_Q_KEY, JSON.stringify(question));
    router.push(`/write?qid=${question.id}`);
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-sky-wash px-6 py-12 text-center">
        <p className="text-ink-soft">질문을 불러오지 못했어요.</p>
        <button
          type="button"
          onClick={() => draw()}
          className="mt-4 rounded-full bg-sky px-5 py-2 text-sm font-medium text-white transition hover:bg-sky-deep"
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (loading && !question) {
    return (
      <div className="rounded-2xl bg-sky-wash px-6 py-12 text-center text-ink-soft">
        질문을 불러오는 중이에요…
      </div>
    );
  }

  if (!question) {
    return (
      <div className="rounded-2xl bg-sky-wash px-6 py-12 text-center">
        <p className="text-xl font-bold text-ink">질문을 전부 보셨어요</p>
        <p className="mt-2 text-sm text-ink-soft">덱을 다시 섞으면 처음부터 다시 만날 수 있어요.</p>
        <button
          type="button"
          onClick={() => draw(undefined, true)}
          className="mt-5 rounded-full bg-sky px-5 py-2 text-sm font-medium text-white transition hover:bg-sky-deep"
        >
          덱 다시 섞기
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-2xl bg-sky-wash px-6 py-12 text-center">
        <p className="text-2xl font-bold leading-snug text-ink sm:text-3xl md:text-4xl">
          {question.text}
        </p>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={handleStart}
          disabled={starting}
          className="flex-1 rounded-full bg-sky px-5 py-3 text-base font-semibold text-white transition hover:bg-sky-deep disabled:opacity-60"
        >
          내 추억 남기기
        </button>
        <button
          type="button"
          onClick={() => draw(question.id)}
          disabled={loading}
          className="flex-1 rounded-full border border-line px-5 py-3 text-base font-medium text-ink transition hover:border-sky disabled:opacity-60"
        >
          다른 질문
        </button>
      </div>
      {remaining !== null && (
        <p className="mt-3 text-center text-xs text-ink-soft">앞으로 {remaining}개의 질문이 더 있어요</p>
      )}
    </div>
  );
}
