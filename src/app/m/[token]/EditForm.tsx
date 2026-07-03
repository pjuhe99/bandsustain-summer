"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EMOTIONS, EMOTION_LABELS, MIN_YEAR, currentYearKST, type Emotion } from "@/lib/constants";
import { charCount } from "@/lib/validation";
import type { PublicMemory } from "@/lib/memories";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function truncateToCount(s: string, max: number): string {
  const chars = [...s];
  if (chars.length <= max) return s;
  return chars.slice(0, max).join("");
}

export default function EditForm({ token, memory }: { token: string; memory: PublicMemory }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);

  const [year, setYear] = useState(String(memory.year));
  const [content, setContent] = useState(memory.content);
  const [nickname, setNickname] = useState(memory.nickname);
  const [emotion, setEmotion] = useState<Emotion | "">(memory.emotion as Emotion);

  const [existingPhoto, setExistingPhoto] = useState<string | null>(memory.photo_path);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<{ year?: string; content?: string; nickname?: string; emotion?: string }>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setPhotoError("jpg, png, webp 형식의 사진만 올릴 수 있어요.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError("사진은 10MB 이하로 올려주세요.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setRemovePhoto(false);
  }

  function handleRemovePhoto() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoError(null);
    setExistingPhoto(null);
    setRemovePhoto(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function validate(): boolean {
    const errors: typeof fieldErrors = {};
    const yearNum = Number(year);
    if (!/^\d{4}$/.test(year) || yearNum < MIN_YEAR || yearNum > currentYearKST()) {
      errors.year = `${MIN_YEAR}년부터 ${currentYearKST()}년까지 4자리로 적어주세요.`;
    }
    if (charCount(content.trim()) < 1) {
      errors.content = "추억을 한 문장 적어주세요.";
    }
    if (charCount(nickname.trim()) < 1) {
      errors.nickname = "닉네임을 적어주세요.";
    }
    if (!emotion) {
      errors.emotion = "감정을 하나 골라주세요.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function submit() {
    if (submitting) return;
    setGeneralError(null);
    setNetworkError(false);
    setSaved(false);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        year: Number(year),
        content: content.trim(),
        nickname: nickname.trim(),
        emotion,
      };
      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      if (photoFile) {
        formData.append("photo", photoFile);
      } else if (removePhoto) {
        formData.append("remove_photo", "1");
      }

      const res = await fetch(`/api/memories/manage/${token}`, { method: "PUT", body: formData });

      if (res.status === 200) {
        setSubmitting(false);
        setSaved(true);
        setPhotoFile(null);
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        setPhotoPreview(null);
        setRemovePhoto(false);
        router.refresh();
        return;
      }

      if (res.status === 400 || res.status === 409 || res.status === 403 || res.status === 404) {
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        setGeneralError(data.message ?? "수정할 수 없어요.");
        setSubmitting(false);
        return;
      }

      if (res.status === 422) {
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        setPhotoFile(null);
        setPhotoPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setGeneralError("사진 업로드에 실패했어요. 사진을 제거하거나 다른 사진을 선택해주세요.");
        setSubmitting(false);
        return;
      }

      throw new Error(`unexpected status ${res.status}`);
    } catch {
      setNetworkError(true);
      setSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submit();
  }

  async function handleDelete() {
    if (deleting) return;
    if (!window.confirm("정말 삭제할까요? 되돌릴 수 없어요.")) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/memories/manage/${token}`, { method: "DELETE" });
      if (res.ok) {
        setDeleted(true);
        router.refresh();
        return;
      }
      setDeleteError("삭제할 수 없어요. 잠시 후 다시 시도해주세요.");
      setDeleting(false);
    } catch {
      setDeleteError("삭제할 수 없어요. 잠시 후 다시 시도해주세요.");
      setDeleting(false);
    }
  }

  if (deleted) {
    return (
      <div className="card-float p-6 text-center">
        <p className="text-base font-semibold text-ink">삭제되었어요.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="card-float px-5 py-6">
          <p className="text-xs text-ink-soft">이 질문에 답했어요</p>
          <p className="mt-1 font-serif text-lg font-bold leading-snug text-night">{memory.question_text}</p>
        </div>

        <div>
          <label htmlFor="year" className="block text-sm font-medium text-ink">
            연도
          </label>
          <input
            id="year"
            inputMode="numeric"
            maxLength={4}
            placeholder="예: 1999"
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
            className="mt-2 w-full rounded-xl border border-line bg-white/75 px-4 py-3 text-ink outline-none backdrop-blur-sm transition focus:border-sky"
          />
          {fieldErrors.year && <p className="mt-1 text-xs text-melon">{fieldErrors.year}</p>}
        </div>

        <div>
          <label htmlFor="content" className="block text-sm font-medium text-ink">
            그해 여름의 한 장면
          </label>
          <textarea
            id="content"
            rows={4}
            placeholder="그 여름의 한 장면을 적어주세요"
            value={content}
            onChange={(e) => {
              const v = e.target.value;
              if (isComposingRef.current) {
                setContent(v);
                return;
              }
              setContent(charCount(v) > 120 ? truncateToCount(v, 120) : v);
            }}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              const v = e.currentTarget.value;
              setContent(charCount(v) > 120 ? truncateToCount(v, 120) : v);
            }}
            className="mt-2 w-full resize-none rounded-xl border border-line bg-white/75 px-4 py-3 text-ink outline-none backdrop-blur-sm transition focus:border-sky"
          />
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs text-melon">{fieldErrors.content}</span>
            <span className="text-xs text-ink-soft">{charCount(content)} / 120</span>
          </div>
        </div>

        <div>
          <label htmlFor="nickname" className="block text-sm font-medium text-ink">
            닉네임
          </label>
          <input
            id="nickname"
            maxLength={20}
            placeholder="닉네임"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="mt-2 w-full rounded-xl border border-line bg-white/75 px-4 py-3 text-ink outline-none backdrop-blur-sm transition focus:border-sky"
          />
          {fieldErrors.nickname && <p className="mt-1 text-xs text-melon">{fieldErrors.nickname}</p>}
        </div>

        <div>
          <p className="text-sm font-medium text-ink">그때 감정</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {EMOTIONS.map((e) => (
              <label
                key={e}
                className={`cursor-pointer rounded-full border px-3 py-2 text-center text-sm backdrop-blur-sm transition-all duration-300 ${
                  emotion === e ? "border-sky bg-sky-wash font-semibold text-sky-deep" : "border-line bg-white/60 text-ink-soft hover:border-sky/50"
                }`}
              >
                <input
                  type="radio"
                  name="emotion"
                  value={e}
                  checked={emotion === e}
                  onChange={() => setEmotion(e)}
                  className="sr-only"
                />
                {EMOTION_LABELS[e]}
              </label>
            ))}
          </div>
          {fieldErrors.emotion && <p className="mt-1 text-xs text-melon">{fieldErrors.emotion}</p>}
        </div>

        <div>
          <p className="text-sm font-medium text-ink">사진 (선택)</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            className="mt-2 w-full text-sm text-ink-soft"
          />
          {photoError && <p className="mt-1 text-xs text-melon">{photoError}</p>}
          {(photoPreview || existingPhoto) && (
            <div className="relative mt-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreview ?? `/uploads/${existingPhoto}`}
                alt="사진 미리보기"
                className="w-full rounded-xl object-cover"
              />
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="absolute right-2 top-2 rounded-full bg-ink/70 px-3 py-1 text-xs text-white"
              >
                제거
              </button>
            </div>
          )}
        </div>

        {generalError && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{generalError}</p>}
        {saved && !generalError && (
          <p className="rounded-xl bg-sky-wash px-4 py-3 text-sm text-sky-deep">수정되었어요.</p>
        )}

        {networkError && (
          <div className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">
            <p>잠시 후 다시 시도해주세요.</p>
            <button
              type="button"
              onClick={submit}
              className="btn-primary mt-2 px-4 py-2 text-xs font-medium"
            >
              다시 시도
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary px-5 py-3 text-base font-semibold"
        >
          {submitting ? "수정하는 중…" : "수정하기"}
        </button>
      </form>

      {deleteError && <p className="rounded-xl bg-melon/10 px-4 py-3 text-sm text-melon">{deleteError}</p>}
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="rounded-full border border-melon px-5 py-3 text-base font-semibold text-melon transition hover:bg-melon/10 disabled:opacity-60"
      >
        {deleting ? "삭제하는 중…" : "삭제하기"}
      </button>
    </div>
  );
}
