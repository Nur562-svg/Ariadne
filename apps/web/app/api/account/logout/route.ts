import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { logoutSession, SESSION_COOKIE } from "@/lib/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const jar = await cookies();
  logoutSession(jar.get(SESSION_COOKIE)?.value);
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: new URL(req.url).protocol === "https:",
    maxAge: 0,
  });
  return NextResponse.json({ ok: true });
}
