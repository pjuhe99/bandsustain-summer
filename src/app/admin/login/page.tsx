import LoginForm from "./LoginForm";

export default function AdminLoginPage() {
  return (
    <div className="mx-auto max-w-sm px-5 py-16">
      <h1 className="text-lg font-bold text-ink">관리자 로그인</h1>
      <LoginForm />
    </div>
  );
}
