import { notFound } from "next/navigation";
import Link from "next/link";
import { getPool } from "@/lib/db";
import { getMemoryByToken } from "@/lib/memories";
import MemoryCard from "@/components/MemoryCard";
import ManageLink from "./ManageLink";

export default async function DonePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const memory = await getMemoryByToken(getPool(), token);
  if (!memory) notFound();

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-center text-xl font-bold text-ink">추억이 남았어요</h1>

      <div className="mt-6">
        <MemoryCard memory={memory} />
      </div>

      <div className="mt-6">
        <ManageLink token={token} year={memory.year} content={memory.content} createdAt={memory.created_at} />
      </div>

      <div className="mt-8">
        <Link
          href={`/year/${memory.year}`}
          className="block rounded-full bg-sky px-5 py-3 text-center text-base font-semibold text-white transition hover:bg-sky-deep"
        >
          같은 해의 여름 보기
        </Link>
      </div>
    </div>
  );
}
