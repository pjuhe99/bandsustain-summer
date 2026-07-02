"use client";

import { useEffect, useState } from "react";

const MANAGE_LINKS_KEY = "summer_manage_links";

type ManageLinkEntry = { token: string; year: number; content30: string; created_at: string };

export default function ManageLink({
  token,
  year,
  content,
  createdAt,
}: {
  token: string;
  year: number;
  content: string;
  createdAt: string;
}) {
  const [copied, setCopied] = useState(false);
  const url = `https://summer.bandsustain.com/m/${token}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(MANAGE_LINKS_KEY);
      const list: ManageLinkEntry[] = raw ? JSON.parse(raw) : [];
      if (!list.some((e) => e.token === token)) {
        list.push({ token, year, content30: [...content].slice(0, 30).join(""), created_at: createdAt });
        localStorage.setItem(MANAGE_LINKS_KEY, JSON.stringify(list));
      }
    } catch {
      // localStorage 접근 실패는 조용히 무시한다 (프라이빗 브라우징 등).
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 접근 실패 시 조용히 무시한다 — 입력창에서 직접 선택해 복사할 수 있다.
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-paper p-5">
      <p className="text-sm font-medium text-ink">나의 관리 링크</p>
      <div className="mt-2 flex items-center gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="flex-1 truncate rounded-xl border border-line bg-sky-wash px-3 py-2 text-xs text-ink-soft"
        />
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 rounded-full bg-sky px-4 py-2 text-xs font-medium text-white transition hover:bg-sky-deep"
        >
          {copied ? "복사됨" : "복사"}
        </button>
      </div>
      <p className="mt-3 text-xs text-ink-soft">
        이 링크가 있어야 수정·삭제할 수 있어요. 브라우저에 저장해두었지만, 따로 보관해주세요
      </p>
    </div>
  );
}
