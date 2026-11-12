/**
 * 读已经落盘的练习。打开页面时不调用模型。
 * 每题的依据必须能在讲义或该页 OCR 里找到。没有 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { readJsonMemoized, repoRoot } from "@/lib/entities";
import { loadPointLecture, type LessonSentence } from "./lesson-lecture.ts";

const ID_RE = /^[\w-]{2,64}$/;

export type PracticeItem = {
  id: string;
  prompt: string;
  answer: string;
  quote: string;
  printed: number;
};

export type PointPractice =
  | { status: "missing" }
  | { status: "failed"; reason: string }
  | { status: "ready"; items: PracticeItem[]; model: string | null };

function compact(text: string): string {
  return text.replace(/\s+/g, "");
}

function pageCompact(chapterId: string, printed: number): string {
  const file = path.resolve(repoRoot(), "data", "chapters", `${chapterId}.blocks.json`);
  const doc = readJsonMemoized<{ pages?: { page?: number | null; text?: string }[] }>(file);
  const pages = Array.isArray(doc?.pages) ? doc.pages : [];
  return compact(
    pages
      .filter((page) => page?.page === printed && typeof page.text === "string")
      .map((page) => page.text as string)
      .join("\n"),
  );
}

function grounded(quote: string, sources: string[]): boolean {
  const folded = compact(quote);
  if (folded.length < 8) return false;
  return sources.some((source) => source.includes(folded));
}

export function loadPointPractice(
  bookId: string,
  chapterId: string,
  pointId: string,
  style: "default" | "adapt" | "en" = "default",
): PointPractice {
  if (!ID_RE.test(bookId) || !ID_RE.test(chapterId) || !ID_RE.test(pointId)) {
    return { status: "missing" };
  }
  const lecture = loadPointLecture(bookId, chapterId, pointId, style);
  if (lecture.status === "missing") {
    return { status: "failed", reason: "没有讲义，所以没有生成新练习。" };
  }
  if (lecture.status === "failed") {
    return { status: "failed", reason: "讲义没有写出来，所以没有生成新练习。" };
  }
  const file = path.resolve(repoRoot(), "data", "lessons", `${pointId}.practice.json`);
  const root = path.resolve(repoRoot());
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return { status: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { status: "failed", reason: "练习文件读不出来。" };
  }
  if (parsed === null || typeof parsed !== "object") return { status: "failed", reason: "练习文件读不出来。" };
  const doc = parsed as Record<string, unknown>;
  if (doc.verified === true) return { status: "failed", reason: "练习文件读不出来。" };
  if (doc.bookId !== bookId || doc.chapterId !== chapterId || doc.pointId !== pointId) return { status: "missing" };
  if (doc.status === "failed") {
    return { status: "failed", reason: typeof doc.reason === "string" ? doc.reason : "练习没有写出来。" };
  }
  if (doc.status !== "ready" || !Array.isArray(doc.items)) {
    return { status: "failed", reason: "练习文件读不出来。" };
  }
  const sources = [pageCompact(chapterId, lecture.sentences[0]?.printed ?? 0)].concat(
    lecture.sentences.map((sentence: LessonSentence) => compact(sentence.text + sentence.quote)),
  );
  const items: PracticeItem[] = [];
  for (const item of doc.items) {
    if (item === null || typeof item !== "object") return { status: "failed", reason: "练习文件读不出来。" };
    const row = item as Record<string, unknown>;
    if (row.verified === true) return { status: "failed", reason: "练习文件读不出来。" };
    if (
      typeof row.id !== "string" ||
      typeof row.prompt !== "string" ||
      typeof row.answer !== "string" ||
      typeof row.quote !== "string" ||
      typeof row.printed !== "number"
    ) {
      return { status: "failed", reason: "练习文件读不出来。" };
    }
    if (!grounded(row.quote, sources)) return { status: "failed", reason: "有一题的依据对不上讲义或这一页原文。" };
    items.push({ id: row.id, prompt: row.prompt, answer: row.answer, quote: row.quote, printed: row.printed });
  }
  if (items.length < 1) return { status: "failed", reason: "练习没有写出来。" };
  const model = typeof doc.model === "string" || doc.model === null ? doc.model : null;
  return { status: "ready", items, model };
}
