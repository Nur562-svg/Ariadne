import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, userForSession } from "@/lib/account";
import { createTopic } from "@/lib/topics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ ok: false, message: "先登录。" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "课题没有写成。" }, { status: 400 });
  }
  const title = body !== null && typeof body === "object" ? (body as { title?: unknown }).title : "";
  const material = body !== null && typeof body === "object" ? (body as { material?: unknown }).material : "";
  if (typeof title !== "string" || typeof material !== "string") {
    return NextResponse.json({ ok: false, message: "课题没有写成。" }, { status: 400 });
  }
  const topic = createTopic(user.id, title, material);
  if (topic === "too-long") {
    return NextResponse.json({ ok: false, message: "短材料太长，这次没有读完。" }, { status: 400 });
  }
  if (!topic) return NextResponse.json({ ok: false, message: "课题没有写成。" }, { status: 400 });
  return NextResponse.json({ ok: true, id: topic.id, title: topic.title });
}
