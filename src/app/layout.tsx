import type { Metadata } from "next";
import Link from "next/link";
import SummerSound from "@/components/SummerSound";
import "./globals.css";

export const metadata: Metadata = {
  title: "우리의 여름",
  description: "당신은 몇 년의 여름을 기억하나요?",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap"
        />
      </head>
      <body className="min-h-screen font-sans antialiased flex flex-col">
        <div aria-hidden="true" className="sky-scene">
          <div className="cloud cloud-1" />
          <div className="cloud cloud-2" />
          <div className="cloud cloud-3" />
          <div className="grain" />
        </div>
        <header className="sticky top-0 z-20 border-b border-white/60 bg-white/55 backdrop-blur-md">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-5 py-4">
            <Link href="/" className="font-serif text-lg font-bold text-night">
              우리의 여름
            </Link>
            <SummerSound />
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-white/60 bg-white/45 backdrop-blur-md">
          <div className="mx-auto max-w-xl px-5 py-6 text-xs text-ink-soft">
            <p className="font-serif">우리의 여름 — 당신은 몇 년의 여름을 기억하나요?</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
