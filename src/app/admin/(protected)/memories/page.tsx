import MemoriesAdmin from "./MemoriesAdmin";

export default function AdminMemoriesPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-lg font-bold text-ink">게시물 관리</h1>
      <MemoriesAdmin />
    </div>
  );
}
