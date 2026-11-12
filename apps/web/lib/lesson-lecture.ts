/**
 * 只读某一知识点的讲义文件。打开页面时不调用模型。
 * 引文去掉空白后必须仍是该印刷页 OCR 正文里的连续片段，否则整篇当失败。
 * 不写 cards，不写 verified:true。
 */

import fs from "node:fs";
import path from "node:path";
import { readJsonMemoized, repoRoot } from "@/lib/entities";

const ID_RE = /^[\w-]{2,64}$/;
const MIN_QUOTE = 8;

export type LessonSentence = {
  id: string;
  text: string;
  quote: string;
  printed: number;
};

export type LessonLecture =
  | { status: "missing" }
  | { status: "failed" }
  | {
      status: "ready";
      sentences: LessonSentence[];
      clinical: LessonSentence[];
      comparisons: LessonSentence[];
      style: "default" | "adapt" | "en";
      model: string | null;
    };

type PageLike = { page?: number | null; text?: string };

function compact(text: string): string {
  return text.replace(/\s+/g, "");
}

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function quoteGrounded(quote: string, pageCompact: string): boolean {
  const folded = compact(quote);
  if (folded.length < MIN_QUOTE) return false;
  return pageCompact.includes(folded);
}

function pageCompactFor(chapterId: string, printed: number): string | null {
  const file = path.resolve(repoRoot(), "data", "chapters", `${chapterId}.blocks.json`);
  if (!insideRepo(file)) return null;
  const doc = readJsonMemoized<{ pages?: PageLike[] }>(file);
  const pages = Array.isArray(doc?.pages) ? doc.pages : [];
  const text = pages
    .filter((page) => page?.page === printed && typeof page.text === "string")
    .map((page) => page.text as string)
    .join("\n");
  return text.trim() ? compact(text) : null;
}

function lectureFile(pointId: string, style: "default" | "adapt" | "en"): string {
  const name = style === "default" ? `${pointId}.lesson.json` : `${pointId}.${style}.lesson.json`;
  return path.resolve(repoRoot(), "data", "lessons", name);
}

function readSentence(item: unknown, printed: number, pageCompact: string): LessonSentence | null {
  if (item === null || typeof item !== "object") return null;
  const row = item as Record<string, unknown>;
  if (row.verified === true) return null;
  if (typeof row.text !== "string" || row.text.trim() === "") return null;
  if (typeof row.quote !== "string" || !quoteGrounded(row.quote, pageCompact)) return null;
  if (row.printed !== printed) return null;
  return { id: row.quote, text: row.text.trim(), quote: row.quote, printed };
}

function readSentenceList(
  value: unknown,
  printed: number,
  pageCompact: string,
  required: boolean,
): LessonSentence[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  if (!required && value.length === 0) return [];
  const rows: LessonSentence[] = [];
  for (const item of value) {
    const row = readSentence(item, printed, pageCompact);
    if (!row || rows.some((kept) => kept.id === row.id)) return null;
    rows.push(row);
  }
  if (required && rows.length < 2) return null;
  return rows;
}

export function loadPointLecture(
  bookId: string,
  chapterId: string,
  pointId: string,
  style: "default" | "adapt" | "en" = "default",
): LessonLecture {
  if (!ID_RE.test(bookId) || !ID_RE.test(chapterId) || !ID_RE.test(pointId)) {
    return { status: "missing" };
  }
  const file = lectureFile(pointId, style);
  if (!insideRepo(file) || !fs.existsSync(file)) return { status: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { status: "failed" };
  }
  if (parsed === null || typeof parsed !== "object") return { status: "failed" };
  const doc = parsed as Record<string, unknown>;
  if (doc.verified === true) return { status: "failed" };
  if (doc.bookId !== bookId || doc.chapterId !== chapterId || doc.pointId !== pointId) {
    return { status: "missing" };
  }
  if (doc.style !== undefined && doc.style !== style) return { status: "missing" };
  if (doc.status !== "ready") return { status: "failed" };
  if (typeof doc.printed !== "number" || !Number.isInteger(doc.printed) || doc.printed < 1) {
    return { status: "failed" };
  }
  const pageCompact = pageCompactFor(chapterId, doc.printed);
  if (!pageCompact) return { status: "failed" };
  const sentences = readSentenceList(doc.sentences, doc.printed, pageCompact, true);
  const clinical = readSentenceList(doc.clinical, doc.printed, pageCompact, false);
  const comparisons = readSentenceList(doc.comparisons, doc.printed, pageCompact, false);
  if (!sentences || !clinical || !comparisons) return { status: "failed" };
  const model = doc.model === null || typeof doc.model === "string" ? doc.model : null;
  return { status: "ready", sentences, clinical, comparisons, style, model };
}
