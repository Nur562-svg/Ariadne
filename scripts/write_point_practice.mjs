#!/usr/bin/env node
/**
 * 按已经落盘的讲义出一组练习。不改讲义，不改卡片，不写 verified:true。
 * 用法：node scripts/write_point_practice.mjs [chapterId] [pointId] --model <目录 id>
 * 没有讲义、没有指定模型、或模型未核对，就写成失败，不换另一家。
 * 每题依据去掉空白后必须能在讲义或该页 OCR 里找到。
 */
import fs from "node:fs";
import path from "node:path";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

const ROOT = path.resolve(import.meta.dirname, "..");
const BOOK_ID = "immunology-3rd";
const argv = process.argv.slice(2);
const positional = [];
let modelId = "";
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--model") {
    modelId = argv[i + 1] || "";
    i += 1;
  } else positional.push(argv[i]);
}
const CHAPTER_ID = positional[0] || "ch05";
const POINT_ID = positional[1] || "immune-cell";

function compact(text) {
  return String(text).replace(/\s+/g, "");
}

function writeDoc(doc) {
  const out = path.join(ROOT, "data", "lessons", `${POINT_ID}.practice.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  process.stderr.write(`wrote ${out} status=${doc.status}\n`);
}

function base(reason, model = null) {
  return {
    bookId: BOOK_ID,
    chapterId: CHAPTER_ID,
    pointId: POINT_ID,
    status: "failed",
    reason,
    model,
    items: [],
  };
}

function provider() {
  if (!modelId) return { error: "没有指定模型。" };
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "models.json"), "utf8"));
  const row = (doc.models || []).find((item) => item.id === modelId);
  if (!row || row.verified !== true || typeof row.requestId !== "string" || !row.requestId) {
    return { error: "这个模型还没有核对。" };
  }
  const apiKey = (process.env[row.env] || "").trim();
  if (!apiKey) return { error: "这个模型没有钥匙。" };
  return { baseURL: row.baseURL, apiKey, model: row.requestId };
}

const lecturePath = path.join(ROOT, "data", "lessons", `${POINT_ID}.lesson.json`);
if (!fs.existsSync(lecturePath)) {
  writeDoc(base("没有讲义，所以没有生成新练习。"));
  process.exit(0);
}
const lecture = JSON.parse(fs.readFileSync(lecturePath, "utf8"));
if (lecture.status !== "ready" || !Array.isArray(lecture.sentences) || lecture.sentences.length < 2) {
  writeDoc(base("讲义没有写出来，所以没有生成新练习。"));
  process.exit(0);
}

const chosen = provider();
if (chosen.error) {
  writeDoc(base(chosen.error));
  process.exit(0);
}

const blocksPath = path.join(ROOT, "data", "chapters", `${CHAPTER_ID}.blocks.json`);
if (!fs.existsSync(blocksPath)) {
  writeDoc(base("这一章没有 OCR 正文。", chosen.model));
  process.exit(0);
}
const blocks = JSON.parse(fs.readFileSync(blocksPath, "utf8"));
const ocr = (blocks.pages || [])
  .filter((page) => page && page.page === lecture.printed && typeof page.text === "string")
  .map((page) => page.text)
  .join("\n");
const lectureText = lecture.sentences.map((sentence) => sentence.text).join("\n");

const client = createOpenAICompatible({ name: "ariadne", baseURL: chosen.baseURL, apiKey: chosen.apiKey });
const prompt = `根据下面的讲义和教材页，出两道题。不要编写外的事实。
输出 JSON：{"items":[{"prompt":"题目","answer":"答案","quote":"依据，必须是讲义或 OCR 里的连续原文"}]}
不要输出 JSON 以外的文字。

讲义：
${lectureText}

OCR：
${ocr}`;

let raw = "";
try {
  const result = await generateText({ model: client(chosen.model), prompt, temperature: 0.1 });
  raw = result.text || "";
} catch (err) {
  process.stderr.write(`model failed: ${err instanceof Error ? err.message : "unknown"}\n`);
  writeDoc(base("模型没有返回练习。", chosen.model));
  process.exit(0);
}

const matched = raw.match(/\{[\s\S]*\}/);
let rows = [];
if (matched) {
  try {
    rows = JSON.parse(matched[0]).items || [];
  } catch {
    rows = [];
  }
}
const sources = [compact(ocr), compact(lectureText)];
const items = [];
for (const row of rows) {
  if (!row || typeof row.prompt !== "string" || typeof row.answer !== "string" || typeof row.quote !== "string") continue;
  const quote = row.quote.trim();
  const folded = compact(quote);
  if (folded.length < 8 || !sources.some((source) => source.includes(folded))) continue;
  items.push({
    id: `q${items.length + 1}`,
    prompt: row.prompt.trim(),
    answer: row.answer.trim(),
    quote,
    printed: lecture.printed,
  });
}
if (items.length < 1) {
  writeDoc(base("没有一题的依据能在讲义或这一页原文里找到。", chosen.model));
  process.exit(0);
}
writeDoc({ ...base(null, chosen.model), status: "ready", items });
