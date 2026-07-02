import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "우리의 여름",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
