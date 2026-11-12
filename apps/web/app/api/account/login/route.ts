import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { loginAccount, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "没有登录。" }, { status: 400 });
  }
  const name = body !== null && typeof body === "object" ? (body as { name?: unknown }).name : "";
  const password = body !== null && typeof body === "object" ? (body as { password?: unknown }).password : "";
  if (typeof name !== "string" || typeof password !== "string") {
    return NextResponse.json({ ok: false, message: "账号或密码不对。" }, { status: 400 });
  }
  const result = loginAccount(name, password);
  if (result.status !== "ok") {
    return NextResponse.json({ ok: false, message: "账号或密码不对。" }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: new URL(req.url).protocol === "https:",
    maxAge: SESSION_MAX_AGE,
  });
  return NextResponse.json({ ok: true, name: result.user.name });
}
