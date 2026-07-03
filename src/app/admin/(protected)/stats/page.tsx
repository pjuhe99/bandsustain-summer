import { redirect } from "next/navigation";
import { getPool } from "@/lib/db";
import { getStats, getQuestionMetrics } from "@/lib/stats";
import { requireAdmin } from "@/lib/adminSession";
import { CATEGORY_LABELS, EMOTION_LABELS, type Emotion } from "@/lib/constants";

function pct(n: number | null): string {
  return n === null ? "-" : `${(n * 100).toFixed(1)}%`;
}

function Bar({ ratio }: { ratio: number }) {
  const width = Math.max(0, Math.min(100, ratio * 100));
  return (
    <div className="h-2 w-full rounded-full bg-sky-wash">
      <div className="h-2 rounded-full bg-sky" style={{ width: `${width}%` }} />
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line px-4 py-4">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-lg font-bold text-ink">{value}</p>
    </div>
  );
}

export default async function AdminStatsPage() {
  // layout에도 가드가 있으나, 페이지 자체에서도 인증을 명시해 다중 방어한다.
  if (!(await requireAdmin())) redirect("/admin/login");

  const pool = getPool();
  const [stats, questions] = await Promise.all([getStats(pool), getQuestionMetrics(pool)]);

  const maxDaily = Math.max(1, ...stats.daily.map((d) => d.count));
  const maxYear = Math.max(1, ...stats.year_distribution.map((y) => y.count));
  const maxEmotion = Math.max(1, ...stats.emotion_distribution.map((e) => e.count));
  const maxMaterial = Math.max(1, ...stats.material_distribution.map((m) => m.count));

  return (
    <div className="flex flex-col gap-10">
      <h1 className="text-lg font-bold text-ink">통계</h1>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="누적 작성 수 (삭제 제외)" value={String(stats.total_memories)} />
        <StatCard label="작성 시작 대비 완료율" value={pct(stats.completion_rate)} />
        <StatCard label="노출 대비 완료 전환율" value={pct(stats.view_to_complete_rate)} />
        <StatCard label="사진 첨부율" value={pct(stats.photo_rate)} />
      </section>
      <p className="-mt-6 text-xs text-ink-soft">
        ※ 완료율은 start 이벤트가 클라이언트 클릭 시에만 기록되어 100%를 넘을 수 있는 추세 참고치예요.
      </p>

      <section>
        <h2 className="text-sm font-bold text-ink">일별 작성 수 (최근 30일)</h2>
        <div className="mt-3 flex flex-col gap-1">
          {stats.daily.map((d) => (
            <div key={d.date} className="flex items-center gap-2 text-xs">
              <span className="w-20 shrink-0 text-ink-soft">{d.date.slice(5)}</span>
              <Bar ratio={d.count / maxDaily} />
              <span className="w-8 shrink-0 text-right text-ink">{d.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold text-ink">연도별 작성 분포</h2>
        <div className="mt-3 flex flex-col gap-1">
          {stats.year_distribution.length === 0 && <p className="text-sm text-ink-soft">데이터가 없어요.</p>}
          {stats.year_distribution.map((y) => (
            <div key={y.year} className="flex items-center gap-2 text-xs">
              <span className="w-16 shrink-0 text-ink-soft">{y.year}년</span>
              <Bar ratio={y.count / maxYear} />
              <span className="w-8 shrink-0 text-right text-ink">{y.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold text-ink">감정 분포</h2>
        <div className="mt-3 flex flex-col gap-1">
          {stats.emotion_distribution.length === 0 && <p className="text-sm text-ink-soft">데이터가 없어요.</p>}
          {stats.emotion_distribution.map((e) => (
            <div key={e.emotion} className="flex items-center gap-2 text-xs">
              <span className="w-16 shrink-0 text-ink-soft">{EMOTION_LABELS[e.emotion as Emotion] ?? e.emotion}</span>
              <Bar ratio={e.count / maxEmotion} />
              <span className="w-8 shrink-0 text-right text-ink">{e.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold text-ink">소재 태그 분포</h2>
        <div className="mt-3 flex flex-col gap-1">
          {stats.material_distribution.length === 0 && <p className="text-sm text-ink-soft">데이터가 없어요.</p>}
          {stats.material_distribution.map((m) => (
            <div key={m.material} className="flex items-center gap-2 text-xs">
              <span className="w-16 shrink-0 text-ink-soft">{m.material}</span>
              <Bar ratio={m.count / maxMaterial} />
              <span className="w-8 shrink-0 text-right text-ink">{m.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold text-ink">신고 및 처리 현황</h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <StatCard label="비노출 대기 (hidden)" value={String(stats.report_summary.pending_hidden)} />
          <StatCard label="총 신고 건수" value={String(stats.report_summary.total_reports)} />
          <StatCard label="삭제된 게시물" value={String(stats.report_summary.deleted)} />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold text-ink">질문별 지표</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-sky-wash text-ink-soft">
              <tr>
                <th className="px-3 py-2">범주</th>
                <th className="px-3 py-2">질문</th>
                <th className="px-3 py-2">상태</th>
                <th className="px-3 py-2">노출</th>
                <th className="px-3 py-2">변경</th>
                <th className="px-3 py-2">시작</th>
                <th className="px-3 py-2">완료</th>
                <th className="px-3 py-2">완료율</th>
              </tr>
            </thead>
            <tbody>
              {questions.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-center text-ink-soft">
                    등록된 질문이 없어요.
                  </td>
                </tr>
              )}
              {questions.map((q) => (
                <tr key={q.id} className="border-t border-line">
                  <td className="px-3 py-2 text-ink-soft">{CATEGORY_LABELS[q.category]}</td>
                  <td className="px-3 py-2 text-ink">{q.text}</td>
                  <td className="px-3 py-2 text-ink-soft">{q.is_active ? "활성" : "비활성"}</td>
                  <td className="px-3 py-2 text-ink">{q.views}</td>
                  <td className="px-3 py-2 text-ink">{q.skips}</td>
                  <td className="px-3 py-2 text-ink">{q.starts}</td>
                  <td className="px-3 py-2 text-ink">{q.completes}</td>
                  <td className="px-3 py-2 text-ink">{pct(q.starts > 0 ? q.completes / q.starts : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
