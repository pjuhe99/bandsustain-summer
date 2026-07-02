"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        router.push("/admin/memories");
        router.refresh();
        return;
      }
      setError("비밀번호가 올바르지 않아요.");
    } catch {
      setError("잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-ink">
          비밀번호
        </label>
        <input
          id="password"
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-ink outline-none focus:border-sky"
        />
      </div>
      {error && <p className="text-xs text-melon">{error}</p>}
      <button
        type="submit"
        disabled={submitting || !password}
        className="rounded-full bg-sky px-5 py-3 text-base font-semibold text-white transition hover:bg-sky-deep disabled:opacity-60"
      >
        {submitting ? "확인 중…" : "로그인"}
      </button>
    </form>
  );
}
