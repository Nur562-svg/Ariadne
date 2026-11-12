import { redirect } from "next/navigation";
import ShellChrome from "@/components/ShellChrome";
import { currentUser } from "@/lib/current-user";

/**
 * 残留 shell 路由组（/ingest /entities /viewer）：
 * 薄 ShellChrome 壳（品牌 + 书桌/书架回链），不再是满宽主导航顶栏。
 * 主导航只在 DeskShell 侧栏（书桌 / 学习 / 复习 / 书架）一套。
 * （/study 已迁入 DeskShell——desk-study-01。）
 * 没有会话时先去 /login，这层壳不渲染。
 */
export const dynamic = "force-dynamic";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <ShellChrome>{children}</ShellChrome>;
}
