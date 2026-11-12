import DeskShell from "@/components/desk/DeskShell";

export const dynamic = "force-dynamic";

/** 邀请链接不进登录门，仍用书桌壳。未登录时页面自己写「先登录，再打开这个邀请。」 */
export default function VisitLayout({ children }: { children: React.ReactNode }) {
  return <DeskShell>{children}</DeskShell>;
}
