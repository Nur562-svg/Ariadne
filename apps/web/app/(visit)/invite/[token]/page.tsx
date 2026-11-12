import Link from "next/link";
import { cookies } from "next/headers";
import { acceptInvite, SESSION_COOKIE, userForSession } from "@/lib/account";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  let message = "先登录，再打开这个邀请。";
  if (user) {
    const result = acceptInvite(token, user.id);
    if (result === "ok") message = "邀请关系已经记下。没有另送积分。";
    if (result === "used") message = "这个邀请已经用过。";
    if (result === "self") message = "这是你自己的邀请。";
    if (result === "missing") message = "没有这个邀请。";
    if (result === "unreadable") message = "邀请没有写成。";
  }
  return (
    <div className="mx-auto w-full max-w-3xl px-8 py-10">
      <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">邀请</h1>
      <p className="mt-6 leading-8 text-foreground/90">{message}</p>
      <Link
        href="/"
        className="mt-6 inline-block text-sm text-cinnabar no-underline hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar"
      >
        回首页
      </Link>
    </div>
  );
}
