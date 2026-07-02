"use client";

import { useCallback, useEffect, useState } from "react";
import { CATEGORIES, CATEGORY_LABELS, MATERIALS, type Category } from "@/lib/constants";

type QuestionRow = {
  id: number;
  category: Category;
  text: string;
  material_tags: string[];
  is_active: boolean;
  views: number;
  skips: number;
  starts: number;
  completes: number;
};

type FormState = { category: Category; text: string; material_tags: string[] };

const EMPTY_FORM: FormState = { category: CATEGORIES[0], text: "", material_tags: [] };

function toggleTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
}

function TagCheckboxes({
  value,
  onChange,
  idPrefix,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  idPrefix: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {MATERIALS.map((m) => (
        <label
          key={m}
          htmlFor={`${idPrefix}-${m}`}
          className="flex items-center gap-1 rounded-full border border-line px-2 py-1 text-xs text-ink-soft"
        >
          <input
            id={`${idPrefix}-${m}`}
            type="checkbox"
            checked={value.includes(m)}
            onChange={() => onChange(toggleTag(value, m))}
          />
          {m}
        </label>
      ))}
    </div>
  );
}

export default function QuestionsAdmin() {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [addForm, setAddForm] = useState<FormState>(EMPTY_FORM);
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<FormState>(EMPTY_FORM);
  const [editError, setEditError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/questions");
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { questions: QuestionRow[] };
      setQuestions(data.questions);
    } catch {
      setError("질문 목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAdding(true);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addForm),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "추가하지 못했어요.");
      }
      setAddForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "추가하지 못했어요.");
    } finally {
      setAdding(false);
    }
  }

  function startEdit(q: QuestionRow) {
    setEditingId(q.id);
    setEditForm({ category: q.category, text: q.text, material_tags: q.material_tags });
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  async function saveEdit(id: number) {
    setEditError(null);
    try {
      const res = await fetch(`/api/admin/questions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "수정하지 못했어요.");
      }
      setEditingId(null);
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "수정하지 못했어요.");
    }
  }

  async function toggleActive(q: QuestionRow) {
    const action = q.is_active ? "비활성화" : "활성화";
    if (!confirm(`이 질문을 ${action}할까요?`)) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/questions/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !q.is_active }),
      });
      if (!res.ok) throw new Error("failed");
      await load();
    } catch {
      setActionError("처리하지 못했어요. 잠시 후 다시 시도해주세요.");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={handleAdd} className="flex flex-col gap-3 rounded-2xl bg-sky-wash px-4 py-4">
        <h2 className="text-sm font-bold text-ink">질문 추가</h2>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="범주"
            value={addForm.category}
            onChange={(e) => setAddForm((f) => ({ ...f, category: e.target.value as Category }))}
            className="rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <input
            aria-label="질문"
            placeholder="질문 문구"
            value={addForm.text}
            onChange={(e) => setAddForm((f) => ({ ...f, text: e.target.value }))}
            className="min-w-64 flex-1 rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
          />
        </div>
        <TagCheckboxes
          value={addForm.material_tags}
          onChange={(tags) => setAddForm((f) => ({ ...f, material_tags: tags }))}
          idPrefix="add"
        />
        {addError && <p className="text-sm text-melon">{addError}</p>}
        <div>
          <button
            type="submit"
            disabled={adding}
            className="rounded-full bg-sky px-5 py-2 text-sm font-semibold text-white hover:bg-sky-deep disabled:opacity-50"
          >
            추가
          </button>
        </div>
      </form>

      {error && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{error}</p>}
      {actionError && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{actionError}</p>}
      {loading && <p className="text-sm text-ink-soft">불러오는 중…</p>}

      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-xs">
          <thead className="bg-sky-wash text-ink-soft">
            <tr>
              <th className="px-3 py-2">범주</th>
              <th className="px-3 py-2">질문</th>
              <th className="px-3 py-2">소재 태그</th>
              <th className="px-3 py-2">노출</th>
              <th className="px-3 py-2">변경</th>
              <th className="px-3 py-2">시작</th>
              <th className="px-3 py-2">완료</th>
              <th className="px-3 py-2">상태</th>
              <th className="px-3 py-2">동작</th>
            </tr>
          </thead>
          <tbody>
            {!loading && questions.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-4 text-center text-ink-soft">
                  등록된 질문이 없어요.
                </td>
              </tr>
            )}
            {questions.map((q) =>
              editingId === q.id ? (
                <tr key={q.id} className="border-t border-line align-top">
                  <td className="px-3 py-2" colSpan={9}>
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap gap-3">
                        <select
                          aria-label="범주 수정"
                          value={editForm.category}
                          onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value as Category }))}
                          className="rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABELS[c]}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="질문 수정"
                          value={editForm.text}
                          onChange={(e) => setEditForm((f) => ({ ...f, text: e.target.value }))}
                          className="min-w-64 flex-1 rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-sky"
                        />
                      </div>
                      <TagCheckboxes
                        value={editForm.material_tags}
                        onChange={(tags) => setEditForm((f) => ({ ...f, material_tags: tags }))}
                        idPrefix={`edit-${q.id}`}
                      />
                      {editError && <p className="text-sm text-melon">{editError}</p>}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(q.id)}
                          className="rounded-full bg-sky px-4 py-2 text-xs font-medium text-white hover:bg-sky-deep"
                        >
                          저장
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="rounded-full border border-line px-4 py-2 text-xs font-medium text-ink-soft hover:bg-sky-wash"
                        >
                          취소
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={q.id} className="border-t border-line">
                  <td className="px-3 py-2 text-ink-soft">{CATEGORY_LABELS[q.category]}</td>
                  <td className="px-3 py-2 text-ink">{q.text}</td>
                  <td className="px-3 py-2 text-ink-soft">{q.material_tags.join(", ") || "-"}</td>
                  <td className="px-3 py-2 text-ink">{q.views}</td>
                  <td className="px-3 py-2 text-ink">{q.skips}</td>
                  <td className="px-3 py-2 text-ink">{q.starts}</td>
                  <td className="px-3 py-2 text-ink">{q.completes}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        q.is_active ? "bg-sky-wash text-sky-deep" : "bg-melon/10 text-melon"
                      }`}
                    >
                      {q.is_active ? "활성" : "비활성"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(q)}
                        className="rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-soft hover:bg-sky-wash"
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(q)}
                        className="rounded-full border border-melon px-3 py-1 text-xs font-medium text-melon hover:bg-melon/10"
                      >
                        {q.is_active ? "비활성화" : "활성화"}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
