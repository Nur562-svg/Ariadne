import { redirect } from "next/navigation";
import LoginForm from "@/components/login/LoginForm";
import { currentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

/**
 * 登录门。不使用书桌壳：没有侧栏，没有 Clew，没有顶栏，没有公告。
 * 已经登录的人去首页。
 */
export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect("/");
  return (
    <main className="mx-auto w-full max-w-3xl px-8 py-10">
      <p className="mono text-sm tracking-widest text-foreground">
        ARIADNE<span className="text-cinnabar">·</span>
      </p>
      <LoginForm />
    </main>
  );
}
