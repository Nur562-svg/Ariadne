#!/usr/bin/env node
/**
 * 用第五章原文给一条课题写回答。短材料读记录里的正文；旧记录仍可按路径读文件。
 * 不改课题记录，不改卡片，不写 verified。
 * 用法：node scripts/write_topic_answer.mjs <课题 id> --model <目录 id>
 * 没有指定、没有核对或没有钥匙就写成失败，原因是「没有模型档位。」不换另一家。
 * 引文去掉空白后必须是第五章某一印刷页 OCR 里的连续片段。对不上的丢掉。
 * 剩下少于两句，整篇失败，不留半篇。
 * 打开页面不跑这个脚本。积分在这里记，同一课题、同一模型、同一份短材料不扣第二次。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

const ROOT = path.resolve(import.meta.dirname, "..");
const BOOK_ID = "immunology-3rd";
const CHAPTER_ID = "ch05";
const ID_RE = /^[a-f0-9]{32}$/;
const MIN_QUOTE = 8;
const MIN_SENTENCES = 2;
const MATERIAL_BYTES = 64 * 1024;

const argv = process.argv.slice(2);
let modelId = "";
const positional = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--model") {
    modelId = argv[i + 1] || "";
    i += 1;
  } else positional.push(argv[i]);
}
const TOPIC_ID = positional[0] || "";

function compact(text) {
  return String(text).replace(/\s+/g, "");
}

function creditCall(body) {
  const runner = `
    import { postCredit, readCreditBalance } from "./lib/credits-ledger.ts";
    const body = JSON.parse(process.env.TOPIC_CREDIT_INPUT);
    const result = body.op === "balance" ? readCreditBalance(body.userId) : postCredit(body.input);
    process.stdout.write(JSON.stringify(result));
  `;
  const res = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--input-type=module", "-e", runner],
    {
      cwd: path.join(ROOT, "apps/web"),
      env: { ...process.env, TOPIC_CREDIT_INPUT: JSON.stringify(body) },
      encoding: "utf8",
    },
  );
  if (res.status !== 0) return { status: "unreadable" };
  try {
    return JSON.parse(res.stdout);
  } catch {
    return { status: "unreadable" };
  }
}

function lectureCost() {
  const file = path.join(ROOT, "config", "credits.json");
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const cost = doc?.fallback?.lecture;
  return Number.isInteger(cost) && cost >= 0 ? cost : null;
}

function readTopic() {
  if (!ID_RE.test(TOPIC_ID)) return null;
  const file = path.join(ROOT, "data", "topics", `${TOPIC_ID}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const row = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!row || row.id !== TOPIC_ID || typeof row.userId !== "string" || !ID_RE.test(row.userId)) return null;
    const material = typeof row.material === "string" && row.material.trim() ? row.material : null;
    const materialPath = typeof row.materialPath === "string" && row.materialPath.trim() ? row.materialPath : null;
    if (!material && !materialPath) return null;
    return { userId: row.userId, material, materialPath };
  } catch {
    return null;
  }
}

function readMaterial(materialPath) {
  if (
    typeof materialPath !== "string" ||
    materialPath.length < 1 ||
    materialPath.length > 240 ||
    materialPath.includes("..") ||
    path.isAbsolute(materialPath)
  ) {
    return { reason: "短材料没有读出来。" };
  }
  const file = path.resolve(ROOT, materialPath);
  if (!(file === ROOT || file.startsWith(ROOT + path.sep)) || !fs.existsSync(file)) {
    return { reason: "短材料没有读出来。" };
  }
  const stat = fs.statSync(file);
  if (!stat.isFile()) return { reason: "短材料没有读出来。" };
  if (stat.size > MATERIAL_BYTES) return { reason: "短材料太长，这次没有读完。" };
  const buf = fs.readFileSync(file);
  if (buf.includes(0)) return { reason: "短材料不是文本。" };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(buf) };
  } catch {
    return { reason: "短材料不是文本。" };
  }
}

function chapterPages() {
  const file = path.join(ROOT, "data", "chapters", "ch05.blocks.json");
  if (!fs.existsSync(file)) return [];
  try {
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(doc.pages)) return [];
    return doc.pages
      .filter((page) => page && Number.isInteger(page.page) && page.page >= 1 && typeof page.text === "string" && page.text.trim())
      .map((page) => ({ page: page.page, text: page.text }))
      .sort((a, b) => a.page - b.page);
  } catch {
    return [];
  }
}

function cardContext() {
  const file = path.join(ROOT, "data", "cards", "ch05.entities.json");
  if (!fs.existsSync(file)) return "";
  try {
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    const lines = [];
    for (const card of doc.cards || []) {
      if (typeof card?.name_zh !== "string") continue;
      const line = typeof card.one_liner === "string" ? card.one_liner : "";
      lines.push(`${card.name_zh}：${line}`);
    }
    return lines.join("\n");
  } catch {
    return "";
  }
}

function providerFromCatalog() {
  if (!modelId) return null;
  const file = path.join(ROOT, "config", "models.json");
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const row = (doc.models || []).find((item) => item.id === modelId);
  if (!row || row.verified !== true || typeof row.requestId !== "string" || !row.requestId) return null;
  const apiKey = (process.env[row.env] || "").trim();
  if (!apiKey || typeof row.baseURL !== "string") return null;
  return { id: row.id, baseURL: row.baseURL, apiKey, requestId: row.requestId };
}

function locate(quote, pages) {
  const folded = compact(quote);
  if (folded.length < MIN_QUOTE) return null;
  const hit = pages.find((page) => compact(page.text).includes(folded));
  return hit ? hit.page : null;
}

function answerPath() {
  return path.join(ROOT, "data", "topics", `${TOPIC_ID}.answer.json`);
}

function writeAnswer(doc) {
  const out = answerPath();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`, { mode: 0o600 });
  process.stderr.write(`wrote ${out} status=${doc.status} sentences=${doc.sentences.length}\n`);
}

function baseDoc(extra) {
  return {
    topicId: TOPIC_ID,
    bookId: BOOK_ID,
    chapterId: CHAPTER_ID,
    model: null,
    status: "failed",
    reason: null,
    materialHash: null,
    sentences: [],
    ...extra,
  };
}

function ledgerHas(userId, key) {
  const file = path.join(ROOT, "data", "credits", `${userId}.jsonl`);
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, "utf8");
  return text.split("\n").some((line) => {
    if (!line) return false;
    try {
      return JSON.parse(line).idempotencyKey === key && JSON.parse(line).ok === true;
    } catch {
      return false;
    }
  });
}

function postLine(userId, key, usable, model, inputTokens, outputTokens) {
  return creditCall({
    op: "post",
    input: {
      userId,
      action: "lecture",
      model,
      inputTokens,
      outputTokens,
      usable,
      idempotencyKey: key,
    },
  });
}

const topic = readTopic();
if (!topic) {
  process.stderr.write("没有这个课题。\n");
  process.exit(1);
}

function materialOf(topic) {
  if (topic.material) {
    const text = topic.material.trim();
    if (Buffer.byteLength(text) > MATERIAL_BYTES) return { reason: "短材料太长，这次没有读完。" };
    return { text };
  }
  return readMaterial(topic.materialPath);
}

const material = materialOf(topic);
if (material.reason) {
  const materialKey = {
    "短材料没有读出来。": "missing",
    "短材料不是文本。": "nottext",
    "短材料太长，这次没有读完。": "toolong",
  }[material.reason];
  writeAnswer(baseDoc({ reason: material.reason }));
  postLine(topic.userId, `topic.${TOPIC_ID}.none.${materialKey}`, false, null, null, null);
  process.exit(0);
}

const materialHash = crypto.createHash("sha256").update(material.text).digest("hex");
const pages = chapterPages();
if (pages.length === 0) {
  writeAnswer(baseDoc({ reason: "这一章没有原文。", materialHash }));
  postLine(topic.userId, `topic.${TOPIC_ID}.none.noocr.${materialHash}`, false, null, null, null);
  process.exit(0);
}

const provider = providerFromCatalog();
if (!provider) {
  writeAnswer(baseDoc({ reason: "没有模型档位。", materialHash }));
  postLine(topic.userId, `topic.${TOPIC_ID}.none.nomodel.${materialHash}`, false, null, null, null);
  process.exit(0);
}

const successKey = `topic.${TOPIC_ID}.${provider.id}.${materialHash}`;
if (ledgerHas(topic.userId, successKey)) {
  process.stderr.write("replay\n");
  process.exit(0);
}

const cost = lectureCost();
const balance = creditCall({ op: "balance", userId: topic.userId });
if (cost === null || balance.status !== "ok") {
  writeAnswer(baseDoc({ reason: "没有完成。", model: provider.id, materialHash }));
  process.exit(0);
}
if (balance.balance < cost) {
  writeAnswer(baseDoc({ reason: "余额不够。", model: provider.id, materialHash }));
  process.exit(0);
}

const ocr = pages.map((page) => `【印刷页 ${page.page}】\n${page.text}`).join("\n\n");
const cards = cardContext();
const prompt = `你是医学教材编辑。学生有一份短材料，请只用下面第五章 OCR 原文里已经有的事实来回答。
课题短材料：
${material.text}

第五章已抽出的知识点，只作上下文，不要把这里的句子当成引文：
${cards || "（这一章没有卡片。）"}

规则：
1. 只写 OCR 正文里已经有的事实。
2. 输出 JSON：{"sentences":[{"text":"一句回答","quote":"从某一印刷页 OCR 逐字抄下的连续原文"}]}
3. quote 必须是 OCR 正文里能逐字找到的连续片段，至少 ${MIN_QUOTE} 个字，不要改写，不要加省略号。
4. sentences 写 4 到 6 句。对不上原文就不要写。
5. 不要输出 JSON 以外的文字。

OCR 正文：
${ocr}`;

const client = createOpenAICompatible({
  name: "ariadne",
  baseURL: provider.baseURL,
  apiKey: provider.apiKey,
});

let raw = "";
let inputTokens = null;
let outputTokens = null;
try {
  const result = await generateText({
    model: client(provider.requestId),
    prompt,
    temperature: 0.1,
  });
  raw = result.text || "";
  const usage = result.usage || {};
  if (Number.isInteger(usage.inputTokens) && Number.isInteger(usage.outputTokens)) {
    inputTokens = usage.inputTokens;
    outputTokens = usage.outputTokens;
  }
} catch (err) {
  process.stderr.write(`model failed: ${err instanceof Error ? err.message : "unknown"}\n`);
  writeAnswer(baseDoc({ reason: "没有完成。", model: provider.id, materialHash }));
  postLine(topic.userId, `topic.${TOPIC_ID}.${provider.id}.${materialHash}.call.${Date.now()}`, false, provider.requestId, null, null);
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

const kept = [];
for (const row of Array.isArray(parsedDoc.sentences) ? parsedDoc.sentences : []) {
  if (!row || typeof row.text !== "string" || typeof row.quote !== "string") continue;
  const text = row.text.trim();
  const quote = row.quote.trim();
  const printed = locate(quote, pages);
  if (!text || printed == null) continue;
  kept.push({ text, quote, printed });
}

if (kept.length < MIN_SENTENCES) {
  writeAnswer(baseDoc({ reason: "回答对不上这一章。", model: provider.id, materialHash }));
  postLine(topic.userId, `topic.${TOPIC_ID}.${provider.id}.${materialHash}.miss.${Date.now()}`, false, provider.requestId, inputTokens, outputTokens);
  process.exit(0);
}

const posted = postLine(topic.userId, successKey, true, provider.requestId, inputTokens, outputTokens);
if (posted.status === "rejected") {
  writeAnswer(baseDoc({ reason: "余额不够。", model: provider.id, materialHash }));
  process.exit(0);
}
if (posted.status !== "appended" && posted.status !== "replay") {
  writeAnswer(baseDoc({ reason: "没有完成。", model: provider.id, materialHash }));
  process.exit(0);
}

writeAnswer({
  ...baseDoc({ model: provider.id, materialHash }),
  status: "ready",
  reason: null,
  sentences: kept,
});
