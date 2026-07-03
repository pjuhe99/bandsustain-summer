import { notFound } from "next/navigation";
import { getPool } from "@/lib/db";
import { getMemoryByToken } from "@/lib/memories";
import MemoryCard from "@/components/MemoryCard";
import EditForm from "./EditForm";

export default async function ManagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const memory = await getMemoryByToken(getPool(), token);
  if (!memory) notFound();

  if (memory.status === "deleted") {
    return (
      <div className="mx-auto max-w-xl px-5 py-16 text-center">
        <p className="text-lg font-semibold text-ink">이 추억은 삭제되었어요.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-center font-serif text-xl font-bold text-night">추억 관리</h1>

      {memory.status === "hidden" && (
        <div className="mt-6 rounded-2xl bg-melon/10 px-5 py-4 text-sm text-melon">
          신고가 접수되어 검토 중인 추억이에요. 검토가 끝나면 다시 공개되거나 삭제될 수 있어요.
        </div>
      )}

      <div className="mt-6">
        <MemoryCard memory={memory} />
      </div>

      <div className="mt-8">
        <EditForm token={token} memory={memory} />
      </div>
    </div>
  );
}
