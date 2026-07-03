"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const RANDOM_PROMPTS = [
  "소나기가 쏟아지던 날의 기억은?",
  "그 여름밤, 바닷가에서의 기억은?",
  "매미 소리 가득하던 방학의 기억은?",
  "첫사랑과 함께 걷던 여름의 기억은?",
];

function RollingPrompt() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % RANDOM_PROMPTS.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <span aria-hidden="true" key={index} className="fade-swap block">
        {RANDOM_PROMPTS[index]}
      </span>
      <span className="sr-only">누군가의 여름 추억 속으로 랜덤 여행</span>
    </>
  );
}

function NavCard({
  href,
  icon,
  title,
  children,
}: {
  href: string;
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="card-float card-lift flex flex-col items-center gap-2 px-4 py-6 text-center">
      <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-wash text-xl">
        {icon}
      </span>
      <span className="font-serif text-sm font-bold text-night">{title}</span>
      <span className="text-xs leading-relaxed text-ink-soft">{children}</span>
    </Link>
  );
}

export default function HomeNavCards({
  yearHref,
  yearTags,
}: {
  yearHref: string;
  yearTags: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <NavCard href={yearHref} icon="📅" title="그 시절, 우리들의 여름">
        {yearTags}
        <br />
        연도별로 모아보기
      </NavCard>
      <NavCard href="/explore" icon="🏷️" title="기억의 조각 찾기">
        #바다 #장마 #그리움
        <br />
        감정·소재 키워드로 보기
      </NavCard>
      <NavCard href="/random" icon="✉️" title="익명의 누군가가 보낸 여름">
        <RollingPrompt />
      </NavCard>
    </div>
  );
}
