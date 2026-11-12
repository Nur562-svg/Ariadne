#!/usr/bin/env node
/**
 * 给一个已抽出的知识点写一页讲义。不改 data/cards，不写 verified:true，不新造题目。
 * 用法：node scripts/write_point_lecture.mjs [chapterId] [pointId] --model <目录 id> [--style default|adapt|en]
 * 缺省章和知识点仍是 ch05 immune-cell。必须指定 config/models.json 里已核对且有钥匙的模型。
 * 没有指定、没有核对或没有钥匙就写成失败，不换另一家。
 * 引文去掉空白后必须是该印刷页 OCR 正文里的连续片段；对不上的句子丢掉。
 * 换风格另存一份，不改写默认讲义。临床或对照对不上就留空。
 */
import fs from "node:fs";
import path from "node:path";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

const ROOT = path.resolve(import.meta.dirname, "..");
const BOOK_ID = "immunology-3rd";
const argv = process.argv.slice(2);
const positional = [];
let style = "default";
let modelId = "";
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--style") {
    style = argv[i + 1] || "";
    i += 1;
  } else if (argv[i] === "--model") {
    modelId = argv[i + 1] || "";
    i += 1;
  } else positional.push(argv[i]);
}
const CHAPTER_ID = positional[0] || "ch05";
const POINT_ID = positional[1] || "immune-cell";
const MIN_QUOTE = 8;
const MIN_SENTENCES = 2;

function compact(text) {
  return String(text).replace(/\s+/g, "");
}

function chapterPages() {
  const file = path.join(ROOT, "data/chapters", `${CHAPTER_ID}.blocks.json`);
  if (!fs.existsSync(file)) return [];
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  return Array.isArray(doc.pages) ? doc.pages : [];
}

function pageText(printed) {
  return chapterPages()
    .filter((page) => page && page.page === printed && typeof page.text === "string")
    .map((page) => page.text)
    .join("\n");
}

function cardLine() {
  const file = path.join(ROOT, "data/cards", `${CHAPTER_ID}.entities.json`);
  if (!fs.existsSync(file)) return null;
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const card = (doc.cards || []).find((item) => item.id === POINT_ID);
  if (!card) return null;
  const citePages = [];
  for (const cite of card.cites || []) {
    if (Number.isInteger(cite?.page) && cite.page >= 1) citePages.push(cite.page);
  }
  const printed = citePages.find((page) => pageText(page).trim().length > 0) ?? null;
  return {
    name: typeof card.name_zh === "string" ? card.name_zh : POINT_ID,
    line: typeof card.one_liner === "string" ? card.one_liner : "",
    printed,
  };
}

function providerFromCatalog() {
  if (!["default", "adapt", "en"].includes(style)) return { error: "没有这一档讲解风格。" };
  if (!modelId) return { error: "没有指定模型。" };
  const file = path.join(ROOT, "config", "models.json");
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const row = (doc.models || []).find((item) => item.id === modelId);
  if (!row || row.verified !== true || typeof row.requestId !== "string" || !row.requestId) {
    return { error: "这个模型还没有核对。" };
  }
  const apiKey = (process.env[row.env] || "").trim();
  if (!apiKey) return { error: "这个模型没有钥匙。" };
  return { baseURL: row.baseURL, apiKey, model: row.requestId };
}

function quoteGrounded(quote, pageCompact) {
  const folded = compact(quote);
  if (folded.length < MIN_QUOTE) return false;
  return pageCompact.includes(folded);
}

function writeDoc(doc) {
  const name = style === "default" ? `${POINT_ID}.lesson.json` : `${POINT_ID}.${style}.lesson.json`;
  const out = path.join(ROOT, "data", "lessons", name);
  if (style === "default" && doc.status === "failed" && fs.existsSync(out)) {
    try {
      const prev = JSON.parse(fs.readFileSync(out, "utf8"));
      if (prev.status === "ready" && Array.isArray(prev.sentences) && prev.sentences.length >= 2) {
        process.stderr.write(`kept ${out} status=ready reason=${doc.reason}\n`);
        return;
      }
    } catch {
      /* 原来的文件读不出来时才覆写失败记录。 */
    }
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  process.stderr.write(`wrote ${out} status=${doc.status} sentences=${doc.sentences.length}\n`);
}

function baseDoc(printed, extra) {
  return {
    bookId: BOOK_ID,
    chapterId: CHAPTER_ID,
    pointId: POINT_ID,
    printed,
    status: "failed",
    reason: null,
    model: null,
    style,
    sentences: [],
    clinical: [],
    comparisons: [],
    ...extra,
  };
}

const card = cardLine();
const printed = card?.printed ?? null;
const ocr = printed == null ? "" : pageText(printed);
if (!card || printed == null || !ocr.trim()) {
  writeDoc(baseDoc(printed, { reason: "这一页没有 OCR 正文，或没有这张卡。" }));
  process.exit(0);
}

const provider = providerFromCatalog();
if (provider.error) {
  writeDoc(baseDoc(printed, { reason: provider.error }));
  process.exit(0);
}

const client = createOpenAICompatible({
  name: "ariadne",
  baseURL: provider.baseURL,
  apiKey: provider.apiKey,
});

const voice = style === "en"
  ? "text 用英文转述，quote 仍是中文原文的连续片段，不要把引文翻译掉。"
  : style === "adapt"
    ? "text 用更短的中文句子说明同一件事。"
    : "text 用教材原来的中文说法。";
const prompt = `你是医学教材编辑。只根据下面这一页的 OCR 正文，为知识点「${card.name}」写一篇短讲义。
已知的一句话（不要另编事实）：${card.line}

规则：
1. 只写这一页原文里已经有的事实。${voice}
2. 输出 JSON：{"sentences":[{"text":"一句讲义","quote":"从 OCR 逐字抄下的连续原文"}],"clinical":[{"text":"临床开头","quote":"连续原文"}],"comparisons":[{"text":"对照的一句","quote":"连续原文"}]}
3. quote 必须是 OCR 正文里能逐字找到的连续片段，至少 ${MIN_QUOTE} 个字，不要改写，不要加省略号。
4. sentences 写 4 到 6 句。这一页没有临床事实或对照时，对应数组留空，不要编。
5. 不要输出 JSON 以外的文字。

OCR 正文：
${ocr}`;

let raw = "";
try {
  const result = await generateText({
    model: client(provider.model),
    prompt,
    temperature: 0.1,
  });
  raw = result.text || "";
} catch (err) {
  process.stderr.write(`model failed: ${err instanceof Error ? err.message : "unknown"}\n`);
  writeDoc(baseDoc(printed, { model: provider.model, reason: "模型没有返回讲义。" }));
  process.exit(0);
}

const matched = raw.match(/\{[\s\S]*\}/);
let parsedDoc = {};
if (matched) {
  try {
    parsedDoc = JSON.parse(matched[0]);
  } catch {
    parsedDoc = {};
  }
}

function keepRows(rows) {
  const kept = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row.text !== "string" || typeof row.quote !== "string") continue;
    const text = row.text.trim();
    const quote = row.quote.trim();
    if (!text || !quoteGrounded(quote, pageCompact)) continue;
    kept.push({ text, quote, printed });
  }
  return kept;
}

const pageCompact = compact(ocr);
const kept = keepRows(parsedDoc.sentences);
const clinical = keepRows(parsedDoc.clinical);
const comparisons = keepRows(parsedDoc.comparisons);

if (kept.length < MIN_SENTENCES) {
  writeDoc(
    baseDoc(printed, {
      model: provider.model,
      reason: `对得上原文的句子有 ${kept.length} 句，不足两句。`,
    }),
  );
  process.exit(0);
}

writeDoc({
  ...baseDoc(printed, { model: provider.model, reason: null }),
  status: "ready",
  sentences: kept,
  clinical,
  comparisons,
});
