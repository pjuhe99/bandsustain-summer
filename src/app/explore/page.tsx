import Link from "next/link";
import { getPool } from "@/lib/db";
import { listFiltered } from "@/lib/memories";
import { EMOTIONS, EMOTION_LABELS, MATERIALS, type Emotion } from "@/lib/constants";
import LoadMoreList from "@/components/LoadMoreList";

const PAGE_SIZE = 20;

function buildHref(params: { emotion?: string; material?: string }): string {
  const sp = new URLSearchParams();
  if (params.emotion) sp.set("emotion", params.emotion);
  if (params.material) sp.set("material", params.material);
  const qs = sp.toString();
  return `/explore${qs ? `?${qs}` : ""}`;
}

function chipClass(active: boolean): string {
  return `rounded-full px-3 py-1.5 text-xs backdrop-blur-sm transition-all duration-300 ${
    active ? "bg-sky text-white shadow-sm" : "bg-white/70 text-sky-deep hover:bg-sky-wash"
  }`;
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ emotion?: string; material?: string }>;
}) {
  const sp = await searchParams;
  const emotion: Emotion | undefined = (EMOTIONS as readonly string[]).includes(sp.emotion ?? "")
    ? (sp.emotion as Emotion)
    : undefined;
  const material: string | undefined = (MATERIALS as readonly string[]).includes(sp.material ?? "")
    ? sp.material
    : undefined;

  const pool = getPool();
  const memories = await listFiltered(pool, { emotion, material, limit: PAGE_SIZE + 1 });
  const hasMore = memories.length > PAGE_SIZE;
  const pageItems = memories.slice(0, PAGE_SIZE);

  const query: Record<string, string> = {};
  if (emotion) query.emotion = emotion;
  if (material) query.material = material;

  return (
    <div className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-center font-serif text-xl font-bold text-night">감정·소재로 탐색하기</h1>

      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href={buildHref({ material })} className={chipClass(!emotion)}>
          감정 전체
        </Link>
        {EMOTIONS.map((e) => (
          <Link key={e} href={buildHref({ emotion: emotion === e ? undefined : e, material })} className={chipClass(emotion === e)}>
            {EMOTION_LABELS[e]}
          </Link>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Link href={buildHref({ emotion })} className={chipClass(!material)}>
          소재 전체
        </Link>
        {MATERIALS.map((m) => (
          <Link key={m} href={buildHref({ emotion, material: material === m ? undefined : m })} className={chipClass(material === m)}>
            #{m}
          </Link>
        ))}
      </div>

      <div className="mt-8">
        {pageItems.length === 0 ? (
          <p className="text-center text-sm text-ink-soft">이 조합의 여름은 아직 없어요.</p>
        ) : (
          <LoadMoreList initial={pageItems} hasMoreInitial={hasMore} query={query} />
        )}
      </div>
    </div>
  );
}
