import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createInvite, SESSION_COOKIE, userForSession } from "@/lib/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ ok: false, message: "先登录。" }, { status: 401 });
  const invite = createInvite(user.id);
  if (!invite) return NextResponse.json({ ok: false, message: "邀请没有写成。" }, { status: 500 });
  const url = new URL(`/invite/${invite.token}`, req.url);
  return NextResponse.json({ ok: true, path: `${url.pathname}` });
}
