import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, updatePreference, userForSession } from "@/lib/account";
import { listModelMenu, listStyles, type LessonStyleId } from "@/lib/model-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ ok: false, message: "先登录。" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "没有记下选择。" }, { status: 400 });
  }
  if (body === null || typeof body !== "object") {
    return NextResponse.json({ ok: false, message: "没有记下选择。" }, { status: 400 });
  }
  const raw = body as { style?: unknown; modelId?: unknown };
  const patch: { style?: LessonStyleId; modelId?: string | null } = {};
  if (raw.style !== undefined) {
    const styles = listStyles();
    if (typeof raw.style !== "string" || !styles.some((item) => item.id === raw.style)) {
      return NextResponse.json({ ok: false, message: "没有这一档讲解风格。" }, { status: 400 });
    }
    patch.style = raw.style as LessonStyleId;
  }
  if (raw.modelId !== undefined) {
    if (raw.modelId === null) {
      patch.modelId = null;
    } else if (typeof raw.modelId === "string" && listModelMenu().some((item) => item.id === raw.modelId)) {
      patch.modelId = raw.modelId;
    } else {
      return NextResponse.json({ ok: false, message: "这个模型现在不可用。" }, { status: 400 });
    }
  }
  const next = updatePreference(user.id, patch);
  if (!next) return NextResponse.json({ ok: false, message: "没有记下选择。" }, { status: 500 });
  return NextResponse.json({ ok: true, style: next.style, modelId: next.modelId });
}
