import type { Metadata } from "next";
import Link from "next/link";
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
      </head>
      <body className="min-h-screen font-sans antialiased flex flex-col">
        <header className="border-b border-line">
          <div className="mx-auto max-w-xl px-5 py-4">
            <Link href="/" className="text-lg font-bold text-ink">
              우리의 여름
            </Link>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-xl px-5 py-6 text-xs text-ink-soft">
            <p>우리의 여름 — 당신은 몇 년의 여름을 기억하나요?</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
