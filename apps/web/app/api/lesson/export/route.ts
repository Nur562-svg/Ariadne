import { NextResponse } from "next/server";
import { loadPointLecture } from "@/lib/lesson-lecture";
import { listStyles, type LessonStyleId } from "@/lib/model-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function plain(status: number, message: string) {
  return new NextResponse(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const bookId = url.searchParams.get("book") ?? "";
  const chapterId = url.searchParams.get("chapter") ?? "";
  const pointId = url.searchParams.get("point") ?? "";
  const styleRaw = url.searchParams.get("style") ?? "default";
  const style: LessonStyleId = styleRaw === "adapt" || styleRaw === "en" ? styleRaw : "default";
  const lecture = loadPointLecture(bookId, chapterId, pointId, style);
  if (lecture.status === "missing") return plain(404, "这一页没有写出讲义。");
  if (lecture.status === "failed") return plain(404, "这一页没有写出讲义。");
  const styleLabel = listStyles().find((item) => item.id === style)?.label ?? style;
  const lines = [
    `风格：${styleLabel}`,
    lecture.model ? `模型：${lecture.model}` : "模型：没有记下。",
    "",
    lecture.clinical.length > 0 ? "临床开头" : "这一页没有临床开头。",
    ...lecture.clinical.map((sentence) => sentence.text),
    "",
    "讲义",
    ...lecture.sentences.map((sentence) => sentence.text),
    "",
    lecture.comparisons.length > 0 ? "对照" : "这一页没有对照。",
    ...lecture.comparisons.map((sentence) => sentence.text),
    "",
  ];
  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${pointId}.txt"`,
    },
  });
}
