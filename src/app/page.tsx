import QuestionDraw from "@/components/QuestionDraw";
import HomeNavCards from "@/components/HomeNavCards";
import { currentYearKST } from "@/lib/constants";
import { getPool } from "@/lib/db";
import { listYearCounts } from "@/lib/memories";

// listYearCounts는 요청마다 최신 연도를 반영해야 하므로 정적 프리렌더링을 막는다.
export const dynamic = "force-dynamic";

export default async function Home() {
  const counts = await listYearCounts(getPool());
  const year = counts.length > 0 ? Math.max(...counts.map((c) => c.year)) : currentYearKST();

  // 추억이 많은 연도 상위 3개를 힌트 태그로 노출 (데이터 없으면 예시 연도)
  const topYears = [...counts]
    .sort((a, b) => b.cnt - a.cnt)
    .slice(0, 3)
    .map((c) => c.year)
    .sort((a, b) => a - b);
  const yearTags = (topYears.length > 0 ? topYears : [1999, 2010, currentYearKST()])
    .map((y) => `#${y}`)
    .join(" ");

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <p className="text-center font-serif text-sm text-ink-soft">
        당신은 몇 년의 여름을 기억하나요?
      </p>

      <div className="mt-6">
        <QuestionDraw />
      </div>

      <div className="mt-12">
        <HomeNavCards yearHref={`/year/${year}`} yearTags={yearTags} />
      </div>
    </div>
  );
}
