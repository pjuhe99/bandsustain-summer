// tsx 테스트가 직접 import하므로 "server-only" 마커는 쓰지 않는다.
import type mysql from "mysql2/promise";
import type { Category } from "./constants";

export type QuestionMetric = {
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

export async function getQuestionMetrics(pool: mysql.Pool): Promise<QuestionMetric[]> {
  const [rows] = await pool.query(`
    SELECT q.id, q.category, q.text, q.material_tags, q.is_active,
           COALESCE(SUM(e.event = 'view'), 0)     views,
           COALESCE(SUM(e.event = 'skip'), 0)     skips,
           COALESCE(SUM(e.event = 'start'), 0)    starts,
           COALESCE(SUM(e.event = 'complete'), 0) completes
    FROM questions q
    LEFT JOIN question_events e ON e.question_id = q.id
    GROUP BY q.id
    ORDER BY q.id
  `);
  return (rows as Record<string, unknown>[]).map((r) => ({
    id: r.id as number,
    category: r.category as Category,
    text: r.text as string,
    material_tags: typeof r.material_tags === "string" ? JSON.parse(r.material_tags as string) : (r.material_tags as string[]),
    is_active: Boolean(r.is_active),
    views: Number(r.views),
    skips: Number(r.skips),
    starts: Number(r.starts),
    completes: Number(r.completes),
  }));
}

export type Stats = {
  daily: { date: string; count: number }[];
  total_memories: number;
  completion_rate: number | null;
  view_to_complete_rate: number | null;
  year_distribution: { year: number; count: number }[];
  photo_rate: number | null;
  emotion_distribution: { emotion: string; count: number }[];
  material_distribution: { material: string; count: number }[];
  report_summary: { pending_hidden: number; total_reports: number; deleted: number };
};

const DAILY_WINDOW = 30;

// "YYYY-MM-DD" 문자열에 대해 캘린더 일 단위 덧셈(프로세스 타임존 무관, UTC 자정 기준 계산만 사용).
function shiftDateStr(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export async function getStats(pool: mysql.Pool): Promise<Stats> {
  // DB 세션 타임존(KST) 기준 "오늘"을 문자열로 받아온다 — 서버 프로세스 타임존에 의존하지 않기 위함.
  const [[todayRow]] = (await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') d")) as [{ d: string }[], unknown];
  const todayStr = todayRow.d;
  const windowStartStr = shiftDateStr(todayStr, -(DAILY_WINDOW - 1));

  const [dailyRows] = await pool.query(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') d, COUNT(*) c
     FROM memories
     WHERE status != 'deleted' AND created_at >= ?
     GROUP BY d`,
    [windowStartStr]
  );
  const dailyMap = new Map<string, number>();
  for (const r of dailyRows as { d: string; c: number }[]) dailyMap.set(r.d, Number(r.c));
  const daily: { date: string; count: number }[] = [];
  for (let i = DAILY_WINDOW - 1; i >= 0; i--) {
    const date = shiftDateStr(todayStr, -i);
    daily.push({ date, count: dailyMap.get(date) ?? 0 });
  }

  const [[totalRow]] = (await pool.query("SELECT COUNT(*) c FROM memories WHERE status != 'deleted'")) as [
    { c: number }[],
    unknown
  ];
  const total_memories = Number(totalRow.c);

  const [[eventRow]] = (await pool.query(`
    SELECT
      SUM(event = 'start')    starts,
      SUM(event = 'complete') completes,
      SUM(event = 'view')     views
    FROM question_events
  `)) as [{ starts: number | null; completes: number | null; views: number | null }[], unknown];
  const starts = Number(eventRow.starts ?? 0);
  const completes = Number(eventRow.completes ?? 0);
  const views = Number(eventRow.views ?? 0);
  // 참고치: start 이벤트는 클라이언트 클릭 시에만 기록되므로(네트워크 실패·직접 작성 등으로
  // start 없이 complete가 잡히면) completion_rate가 100%를 넘을 수 있다. 절대 지표가 아닌
  // 추세 참고용이다.
  const completion_rate = starts > 0 ? completes / starts : null;
  const view_to_complete_rate = views > 0 ? completes / views : null;

  const [yearRows] = await pool.query(
    "SELECT year, COUNT(*) count FROM memories WHERE status != 'deleted' GROUP BY year ORDER BY year"
  );
  const year_distribution = (yearRows as { year: number; count: number }[]).map((r) => ({
    year: Number(r.year),
    count: Number(r.count),
  }));

  const [[photoRow]] = (await pool.query(
    "SELECT SUM(photo_path IS NOT NULL) withPhoto, COUNT(*) total FROM memories WHERE status != 'deleted'"
  )) as [{ withPhoto: number | null; total: number }[], unknown];
  const photoTotal = Number(photoRow.total);
  const photo_rate = photoTotal > 0 ? Number(photoRow.withPhoto ?? 0) / photoTotal : null;

  const [emotionRows] = await pool.query(
    "SELECT emotion, COUNT(*) count FROM memories WHERE status != 'deleted' GROUP BY emotion ORDER BY count DESC"
  );
  const emotion_distribution = (emotionRows as { emotion: string; count: number }[]).map((r) => ({
    emotion: r.emotion,
    count: Number(r.count),
  }));

  // MariaDB 10.5는 JSON_TABLE을 지원하지 않아(10.6+ 전용), material_tags를 앱단에서 파싱/집계한다.
  const [matRows] = await pool.query(
    "SELECT q.material_tags FROM memories m JOIN questions q ON q.id = m.question_id WHERE m.status != 'deleted'"
  );
  const matCounts = new Map<string, number>();
  for (const row of matRows as { material_tags: unknown }[]) {
    const tags: string[] = typeof row.material_tags === "string" ? JSON.parse(row.material_tags) : (row.material_tags as string[]);
    for (const t of tags) matCounts.set(t, (matCounts.get(t) ?? 0) + 1);
  }
  const material_distribution = [...matCounts.entries()]
    .map(([material, count]) => ({ material, count }))
    .sort((a, b) => b.count - a.count || a.material.localeCompare(b.material));

  const [[reportRow]] = (await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM memories WHERE status = 'hidden')  pending_hidden,
      (SELECT COUNT(*) FROM reports)                           total_reports,
      (SELECT COUNT(*) FROM memories WHERE status = 'deleted') deleted
  `)) as [{ pending_hidden: number; total_reports: number; deleted: number }[], unknown];

  return {
    daily,
    total_memories,
    completion_rate,
    view_to_complete_rate,
    year_distribution,
    photo_rate,
    emotion_distribution,
    material_distribution,
    report_summary: {
      pending_hidden: Number(reportRow.pending_hidden),
      total_reports: Number(reportRow.total_reports),
      deleted: Number(reportRow.deleted),
    },
  };
}
