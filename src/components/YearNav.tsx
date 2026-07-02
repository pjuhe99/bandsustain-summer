"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MIN_YEAR } from "@/lib/constants";

export default function YearNav({
  year,
  currentYear,
  yearCounts,
}: {
  year: number;
  currentYear: number;
  yearCounts: { year: number; cnt: number }[];
}) {
  const router = useRouter();
  const countMap = new Map(yearCounts.map((c) => [c.year, c.cnt]));
  const prevYear = year - 1;
  const nextYear = year + 1;
  const prevDisabled = prevYear < MIN_YEAR;
  const nextDisabled = nextYear > currentYear;

  const years: number[] = [];
  for (let y = currentYear; y >= MIN_YEAR; y--) years.push(y);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between gap-2">
        {prevDisabled ? (
          <span className="text-sm text-ink-soft/40">← {prevYear}년</span>
        ) : (
          <Link href={`/year/${prevYear}`} className="text-sm text-sky-deep underline underline-offset-4">
            ← {prevYear}년
          </Link>
        )}
        <h1 className="text-xl font-bold text-ink">{year}년의 여름</h1>
        {nextDisabled ? (
          <span className="text-sm text-ink-soft/40">{nextYear}년 →</span>
        ) : (
          <Link href={`/year/${nextYear}`} className="text-sm text-sky-deep underline underline-offset-4">
            {nextYear}년 →
          </Link>
        )}
      </div>
      <select
        aria-label="연도 선택"
        value={year}
        onChange={(e) => router.push(`/year/${e.target.value}`)}
        className="rounded-full border border-line bg-paper px-4 py-2 text-sm text-ink"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}년{countMap.has(y) ? ` (${countMap.get(y)})` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}
