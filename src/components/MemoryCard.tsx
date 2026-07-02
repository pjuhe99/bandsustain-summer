import type { PublicMemory } from "@/lib/memories";
import { EMOTION_LABELS, type Emotion } from "@/lib/constants";
import ReactionBar from "@/components/ReactionBar";

export default function MemoryCard({
  memory,
  showActions,
}: {
  memory: PublicMemory;
  showActions?: boolean;
}) {
  const emotionLabel = EMOTION_LABELS[memory.emotion as Emotion] ?? memory.emotion;

  return (
    <article className="rounded-2xl border border-line bg-paper p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-3xl font-bold text-sky-deep">{memory.year}</span>
        <span className="text-xs text-ink-soft">{emotionLabel}</span>
      </div>
      <p className="mt-1 text-xs text-ink-soft">{memory.question_text}</p>

      {memory.photo_path && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/uploads/${memory.photo_path}`}
          alt=""
          className="mt-4 w-full rounded-xl object-cover"
        />
      )}

      <p className="mt-4 text-lg leading-relaxed text-ink whitespace-pre-wrap break-words">
        {memory.content}
      </p>

      <p className="mt-3 text-sm text-ink-soft">— {memory.nickname}</p>

      {memory.material_tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {memory.material_tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-sky-wash px-3 py-1 text-xs text-sky-deep"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {showActions && <ReactionBar memoryId={memory.id} initialReactions={memory.reactions} />}
    </article>
  );
}
