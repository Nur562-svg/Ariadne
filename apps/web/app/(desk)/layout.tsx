import { redirect } from "next/navigation";
import DeskShell from "@/components/desk/DeskShell";
import { currentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

/**
 * 书桌、课文、书架、图鉴、首页和学习都在这组里。
 * 没有会话时先去 /login，三栏壳不渲染。/invite 不在这组。
 */
export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <DeskShell>{children}</DeskShell>;
}
