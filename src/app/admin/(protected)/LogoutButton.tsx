"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // 네트워크 실패해도 로그인 페이지로 보낸다(쿠키가 안 지워졌으면 재로그인 흐름에서 정리).
    }
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={busy}
      className="ml-auto text-ink-soft hover:text-melon disabled:opacity-60"
    >
      로그아웃
    </button>
  );
}
