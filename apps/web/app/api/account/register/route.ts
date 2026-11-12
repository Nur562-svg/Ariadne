import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { registerAccount, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "账号没有写成。" }, { status: 400 });
  }
  const name = body !== null && typeof body === "object" ? (body as { name?: unknown }).name : "";
  const password = body !== null && typeof body === "object" ? (body as { password?: unknown }).password : "";
  if (typeof name !== "string" || typeof password !== "string") {
    return NextResponse.json({ ok: false, message: "请填写名字和密码。" }, { status: 400 });
  }
  const result = registerAccount(name, password);
  if (result.status === "taken") {
    return NextResponse.json({ ok: false, message: "这个名字已经有了。" }, { status: 409 });
  }
  if (result.status === "invalid") {
    return NextResponse.json({ ok: false, message: "名字用 2 到 32 个字，密码至少 8 位。" }, { status: 400 });
  }
  if (result.status !== "ok") {
    return NextResponse.json({ ok: false, message: "账号没有写成。" }, { status: 500 });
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
