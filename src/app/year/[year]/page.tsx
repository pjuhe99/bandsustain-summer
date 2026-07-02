import { notFound } from "next/navigation";
import Link from "next/link";
import { getPool } from "@/lib/db";
import { listByYear, listYearCounts } from "@/lib/memories";
import { MIN_YEAR, currentYearKST } from "@/lib/constants";
import LoadMoreList from "@/components/LoadMoreList";
import YearNav from "@/components/YearNav";

const PAGE_SIZE = 20;

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year: yearParam } = await params;
  const currentYear = currentYearKST();
  if (!/^\d{4}$/.test(yearParam)) notFound();
  const year = Number(yearParam);
  if (!Number.isInteger(year) || year < MIN_YEAR || year > currentYear) notFound();

  const pool = getPool();
  const [memories, yearCounts] = await Promise.all([
    listByYear(pool, year, { limit: PAGE_SIZE + 1 }),
    listYearCounts(pool),
  ]);
  const hasMore = memories.length > PAGE_SIZE;
  const pageItems = memories.slice(0, PAGE_SIZE);

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <YearNav year={year} currentYear={currentYear} yearCounts={yearCounts} />

      {pageItems.length === 0 ? (
        <div className="mt-12 flex flex-col items-center gap-4 text-center">
          <p className="text-sm text-ink-soft">
            아직 {year}년의 여름 기억이 없어요. 첫 번째 추억을 남겨주세요.
          </p>
          <Link
            href="/"
            className="rounded-full bg-sky px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-sky-deep"
          >
            내 추억 남기기
          </Link>
        </div>
      ) : (
        <div className="mt-8">
          <LoadMoreList initial={pageItems} hasMoreInitial={hasMore} query={{ year: String(year) }} />
        </div>
      )}
    </div>
  );
}
