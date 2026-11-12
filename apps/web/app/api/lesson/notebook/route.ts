import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, userForSession } from "@/lib/account";
import { loadPointLecture } from "@/lib/lesson-lecture";
import { toggleNotebookSentence } from "@/lib/lesson-notebook";
import type { LessonStyleId } from "@/lib/model-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ ok: false, message: "先登录。" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "没有记下。" }, { status: 400 });
  }
  if (body === null || typeof body !== "object") {
    return NextResponse.json({ ok: false, message: "没有记下。" }, { status: 400 });
  }
  const raw = body as { bookId?: unknown; chapterId?: unknown; pointId?: unknown; sentenceId?: unknown; style?: unknown };
  if (
    typeof raw.bookId !== "string" ||
    typeof raw.chapterId !== "string" ||
    typeof raw.pointId !== "string" ||
    typeof raw.sentenceId !== "string"
  ) {
    return NextResponse.json({ ok: false, message: "没有记下。" }, { status: 400 });
  }
  const style: LessonStyleId = raw.style === "adapt" || raw.style === "en" ? raw.style : "default";
  const lecture = loadPointLecture(raw.bookId, raw.chapterId, raw.pointId, style);
  if (lecture.status !== "ready") {
    return NextResponse.json({ ok: false, message: "这篇讲义里没有这句话。" }, { status: 400 });
  }
  const saved = toggleNotebookSentence(
    user.id,
    raw.pointId,
    raw.sentenceId,
    lecture.sentences.map((sentence) => sentence.id),
  );
  if (!saved) return NextResponse.json({ ok: false, message: "这篇讲义里没有这句话。" }, { status: 400 });
  return NextResponse.json({ ok: true, sentenceIds: saved.sentenceIds });
}
