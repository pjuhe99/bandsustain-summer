import QuestionsAdmin from "./QuestionsAdmin";

export default function AdminQuestionsPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-lg font-bold text-ink">질문 관리</h1>
      <QuestionsAdmin />
    </div>
  );
}
