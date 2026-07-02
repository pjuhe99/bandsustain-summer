import Link from "next/link";
import QuestionDraw from "@/components/QuestionDraw";
import { currentYearKST } from "@/lib/constants";

export default function Home() {
  const year = currentYearKST();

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
