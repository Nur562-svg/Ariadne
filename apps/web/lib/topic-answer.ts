/**
 * 课题回答只展示已经落盘、并且能在第五章 OCR 里找到引文的句子。
 * 打开页面不调用模型。没有 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";
import type { TopicRecord } from "./topics.ts";

const ID_RE = /^[a-f0-9]{32}$/;
export const TOPIC_BOOK_ID = "immunology-3rd";
export const TOPIC_CHAPTER_ID = "ch05";
const MIN_QUOTE = 8;
const MIN_SENTENCES = 2;
const MATERIAL_BYTES = 64 * 1024;

export type TopicSentence = { text: string; quote: string; printed: number };

export type TopicMaterial =
  | { ok: true; text: string }
  | { ok: false; reason: "短材料没有读出来。" | "短材料不是文本。" | "短材料太长，这次没有读完。" };

export type TopicAnswerView =
  | { kind: "missing" }
  | { kind: "reason"; reason: string }
  | { kind: "sentences"; sentences: TopicSentence[] };

type OcrPage = { page: number; text: string };

function topicsDir(): string | null {
  const root = path.resolve(repoRoot());
  const dir = path.resolve(root, "data", "topics");
  return dir.startsWith(root + path.sep) ? dir : null;
}

function compact(text: string): string {
  return text.replace(/\s+/g, "");
}

export function chapterFivePages(): OcrPage[] {
  const file = path.resolve(repoRoot(), "data", "chapters", "ch05.blocks.json");
  const root = path.resolve(repoRoot());
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
  if (parsed === null || typeof parsed !== "object" || !Array.isArray((parsed as { pages?: unknown }).pages)) return [];
  const pages: OcrPage[] = [];
  for (const item of (parsed as { pages: unknown[] }).pages) {
    if (item === null || typeof item !== "object") continue;
    const row = item as { page?: unknown; text?: unknown };
    if (!Number.isInteger(row.page) || (row.page as number) < 1 || typeof row.text !== "string" || !row.text.trim()) continue;
    pages.push({ page: row.page as number, text: row.text });
  }
  pages.sort((a, b) => a.page - b.page);
  return pages;
}

export function groundSentences(rows: TopicSentence[], pages: OcrPage[]): TopicSentence[] {
  const folded = pages.map((page) => ({ page: page.page, text: compact(page.text) }));
  const kept: TopicSentence[] = [];
  for (const row of rows) {
    const quote = compact(row.quote);
    if (quote.length < MIN_QUOTE) continue;
    const hit = folded.find((page) => page.text.includes(quote));
    if (!hit || hit.page !== row.printed) continue;
    kept.push({ text: row.text.trim(), quote: row.quote.trim(), printed: hit.page });
  }
  return kept;
}

export function topicMaterial(topic: Pick<TopicRecord, "material" | "materialPath">): TopicMaterial {
  if (topic.material !== null) {
    if (Buffer.byteLength(topic.material, "utf8") > MATERIAL_BYTES) {
      return { ok: false, reason: "短材料太长，这次没有读完。" };
    }
    return { ok: true, text: topic.material };
  }
  if (topic.materialPath) return readTopicMaterial(topic.materialPath);
  return { ok: false, reason: "短材料没有读出来。" };
}

export function readTopicMaterial(materialPath: string): TopicMaterial {
  const root = path.resolve(repoRoot());
  if (
    materialPath.length < 1 ||
    materialPath.length > 240 ||
    materialPath.includes("..") ||
    path.isAbsolute(materialPath)
  ) {
    return { ok: false, reason: "短材料没有读出来。" };
  }
  const file = path.resolve(root, materialPath);
  if (!(file === root || file.startsWith(root + path.sep)) || !fs.existsSync(file)) {
    return { ok: false, reason: "短材料没有读出来。" };
  }
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    return { ok: false, reason: "短材料没有读出来。" };
  }
  if (!stat.isFile()) return { ok: false, reason: "短材料没有读出来。" };
  if (stat.size > MATERIAL_BYTES) return { ok: false, reason: "短材料太长，这次没有读完。" };
  let buf: Buffer;
  try {
    buf = fs.readFileSync(file);
  } catch {
    return { ok: false, reason: "短材料没有读出来。" };
  }
  if (buf.includes(0)) return { ok: false, reason: "短材料不是文本。" };
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(buf) };
  } catch {
    return { ok: false, reason: "短材料不是文本。" };
  }
}

function asSentence(item: unknown): TopicSentence | null {
  if (item === null || typeof item !== "object") return null;
  const row = item as Record<string, unknown>;
  if (typeof row.text !== "string" || typeof row.quote !== "string" || !Number.isInteger(row.printed)) return null;
  const text = row.text.trim();
  const quote = row.quote.trim();
  if (!text || !quote || (row.printed as number) < 1) return null;
  return { text, quote, printed: row.printed as number };
}

export function presentTopicAnswer(topicId: string): TopicAnswerView {
  if (!ID_RE.test(topicId)) return { kind: "missing" };
  const dir = topicsDir();
  if (!dir) return { kind: "reason", reason: "回答没有读出来。" };
  const file = path.resolve(dir, `${topicId}.answer.json`);
  if (!file.startsWith(dir + path.sep)) return { kind: "reason", reason: "回答没有读出来。" };
  if (!fs.existsSync(file)) return { kind: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { kind: "reason", reason: "回答没有读出来。" };
  }
  if (parsed === null || typeof parsed !== "object") return { kind: "reason", reason: "回答没有读出来。" };
  const row = parsed as Record<string, unknown>;
  if (row.verified === true) return { kind: "reason", reason: "回答对不上这一章。" };
  if (row.status === "failed") {
    return { kind: "reason", reason: typeof row.reason === "string" && row.reason ? row.reason : "回答没有读出来。" };
  }
  if (row.status !== "ready" || !Array.isArray(row.sentences)) return { kind: "reason", reason: "回答没有读出来。" };
  const sentences: TopicSentence[] = [];
  for (const item of row.sentences) {
    const sentence = asSentence(item);
    if (sentence) sentences.push(sentence);
  }
  const grounded = groundSentences(sentences, chapterFivePages());
  if (grounded.length < MIN_SENTENCES) return { kind: "reason", reason: "回答对不上这一章。" };
  return { kind: "sentences", sentences: grounded };
}
