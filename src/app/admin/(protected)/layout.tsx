import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAdmin } from "@/lib/adminSession";

export default async function AdminProtectedLayout({ children }: { children: React.ReactNode }) {
  const ok = await requireAdmin();
  if (!ok) redirect("/admin/login");

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <nav className="mb-6 flex items-center gap-4 border-b border-line pb-4 text-sm">
        <Link href="/admin/memories" className="font-medium text-ink hover:text-sky-deep">
          게시물 관리
        </Link>
        <Link href="/admin/questions" className="text-ink-soft hover:text-sky-deep">
          질문 관리
        </Link>
        <Link href="/admin/stats" className="text-ink-soft hover:text-sky-deep">
          통계
        </Link>
        <a href="/api/admin/logout" className="ml-auto text-ink-soft hover:text-melon">
          로그아웃
        </a>
      </nav>
      {children}
    </div>
  );
}
