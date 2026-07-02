import Link from "next/link";
import QuestionDraw from "@/components/QuestionDraw";
import { currentYearKST } from "@/lib/constants";
import { getPool } from "@/lib/db";
import { listYearCounts } from "@/lib/memories";

// listYearCounts는 요청마다 최신 연도를 반영해야 하므로 정적 프리렌더링을 막는다.
export const dynamic = "force-dynamic";

export default async function Home() {
  const counts = await listYearCounts(getPool());
  const year = counts.length > 0 ? Math.max(...counts.map((c) => c.year)) : currentYearKST();

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <p className="text-center text-sm text-ink-soft">당신은 몇 년의 여름을 기억하나요?</p>

      <div className="mt-6">
        <QuestionDraw />
      </div>

      <div className="mt-12 flex flex-col items-center gap-3 text-sm">
        <Link href={`/year/${year}`} className="text-sky-deep underline underline-offset-4">
          연도별 보기
        </Link>
        <Link href="/explore" className="text-sky-deep underline underline-offset-4">
          감정·소재별 보기
        </Link>
        <Link href="/random" className="text-sky-deep underline underline-offset-4">
          무작위 추억
        </Link>
      </div>
    </div>
  );
}
