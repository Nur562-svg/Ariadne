/**
 * 课文页只读装配：章配置、blocks、实体卡、PDF 路径。
 * 不写 entities、不写 verified、不生成讲义。印刷页只来自配置换算或 blocks 文件里的记录。
 * 服务端专用（node:fs）。不要从客户端组件引用。
 */

import fs from "node:fs";
import path from "node:path";
import {
  loadBooks,
  loadCards,
  loadChapters,
  readJsonMemoized,
  repoRoot,
  type ChapterConfig,
  type Cite,
} from "@/lib/entities";
import { loadToc, type TocEntry } from "@/lib/toc";

const ID_RE = /^[\w-]{2,64}$/;

export type LessonNavChapter = {
  /** 名单里的唯一键。目录槽位不是配置章 id。 */
  id: string;
  title: string;
  /** 章配置在，且 blocks 数组已经写出。否则侧栏不给链接。 */
  enterable: boolean;
  note?: string;
  /** 能进课文时用的配置章 id。缺省则链接用 id。 */
  lessonChapterId?: string;
  /** 目录行尾的印刷页。没有则为 null，不编页码。 */
  printed?: number | null;
};

export type LessonPageRef = {
  printed: number;
  physical: number;
};

export type LessonField = {
  label: string;
  value: string;
  cite?: Cite;
};

export type LessonConfusion = {
  vs: string;
  tip: string;
};

export type LessonAtom = {
  id: string;
  prompt: string;
  answer: string;
  cite?: Cite;
};

export type LessonPoint = {
  id: string;
  name: string;
  line: string;
  cite?: Cite;
  fields: LessonField[];
  confusions: LessonConfusion[];
  atoms: LessonAtom[];
};

export type LessonReady = {
  bookId: string;
  bookTitle: string;
  chapterId: string;
  title: string;
  physicalStart: number;
  physicalEnd: number;
  pageOffset: number;
  /** 配置换算「物理页 − pageOffset」。换不出正区间则为 null，不编页码。 */
  configPrinted: { start: number; end: number } | null;
  blockCount: number;
  filePages: LessonPageRef[];
  /** 文件里的印刷页序列是否正好等于配置换算的闭区间。 */
  pagesMatchConfig: boolean;
  /** 同一印刷页在文件里对上了不同物理页。原图用先出现的一条。 */
  physicalConflict: boolean;
  cardCount: number;
  points: LessonPoint[];
  /** 相对仓库根的 PDF。文件不在磁盘上则为 null。 */
  pdfRel: string | null;
  facts: string[];
};

export type LessonLoad =
  | { status: "need-choice" }
  | { status: "no-book" }
  | { status: "no-chapter" }
  | { status: "unparsed"; title: string }
  | { status: "ready"; lesson: LessonReady };

type PageLike = { page?: number | null; physicalPage?: number | null };

type BlocksDoc = {
  source?: string;
  blocks?: unknown[];
  pages?: PageLike[];
};

function isId(id: string | undefined): id is string {
  return typeof id === "string" && ID_RE.test(id);
}

function blocksFile(chapterId: string): string {
  return path.join(repoRoot(), "data", "chapters", `${chapterId}.blocks.json`);
}

function readBlocks(chapterId: string): BlocksDoc | undefined {
  if (!isId(chapterId)) return undefined;
  return readJsonMemoized<BlocksDoc>(blocksFile(chapterId));
}

function blockCountOf(doc: BlocksDoc | undefined): number {
  return Array.isArray(doc?.blocks) ? doc.blocks.length : 0;
}

function pairsFrom(raw: PageLike[]): { pages: LessonPageRef[]; physicalConflict: boolean } {
  const map = new Map<number, number>();
  let physicalConflict = false;
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const printed = item.page;
    const physical = item.physicalPage;
    if (typeof printed !== "number" || !Number.isInteger(printed) || printed < 1) continue;
    if (typeof physical !== "number" || !Number.isInteger(physical) || physical < 1) continue;
    const prev = map.get(printed);
    if (prev != null && prev !== physical) {
      physicalConflict = true;
      continue;
    }
    if (prev == null) map.set(printed, physical);
  }
  const pages = [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([printed, physical]) => ({ printed, physical }));
  return { pages, physicalConflict };
}

function pagePairs(doc: BlocksDoc | undefined): { pages: LessonPageRef[]; physicalConflict: boolean } {
  const fromPages = pairsFrom(Array.isArray(doc?.pages) ? doc.pages : []);
  if (fromPages.pages.length > 0) return fromPages;
  const blocks = Array.isArray(doc?.blocks) ? (doc.blocks as PageLike[]) : [];
  return pairsFrom(blocks);
}

function configPrintedRange(
  physicalStart: number,
  physicalEnd: number,
  pageOffset: number,
): { start: number; end: number } | null {
  const start = physicalStart - pageOffset;
  const end = physicalEnd - pageOffset;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) return null;
  return { start, end };
}

function contiguous(nums: number[]): boolean {
  return nums.every((n, i) => i === 0 || n === nums[i - 1]! + 1);
}

function formatFilePages(pages: LessonPageRef[]): string {
  if (pages.length === 0) return "文件里没有同时带印刷页和物理页的记录";
  const printed = pages.map((p) => p.printed);
  const physical = pages.map((p) => p.physical);
  if (contiguous(printed) && contiguous(physical)) {
    const a = pages[0]!;
    const b = pages[pages.length - 1]!;
    return `p.${a.printed}–p.${b.printed}（${pages.length} 页，物理页 ${a.physical}–${b.physical}）`;
  }
  return pages.map((p) => `p.${p.printed}（物理页 ${p.physical}）`).join("、");
}

function pagesMatch(config: { start: number; end: number } | null, pages: LessonPageRef[]): boolean {
  if (!config) return false;
  if (pages.length !== config.end - config.start + 1) return false;
  return pages.every((p, i) => p.printed === config.start + i);
}

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function configuredPdfRel(): string | undefined {
  const cfg = readJsonMemoized<{ pdf?: string }>(path.join(repoRoot(), "config", "chapter.json"));
  return typeof cfg?.pdf === "string" && cfg.pdf.trim() ? cfg.pdf.trim() : undefined;
}

/** 先用这一章 blocks 记录的 source，再用书的 source，再用 chapter.json 的 pdf。必须落在仓库内且文件存在。 */
export function resolveLessonPdfRel(bookSource: string | undefined, blocksSource: string | undefined): string | null {
  const candidates = [blocksSource, bookSource, configuredPdfRel()].filter(
    (s): s is string => typeof s === "string" && s.trim().length > 0,
  );
  const root = path.resolve(repoRoot());
  for (const rel of candidates) {
    const abs = path.resolve(root, rel);
    if (!insideRepo(abs)) continue;
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        return path.relative(root, abs);
      }
    } catch {
      continue;
    }
  }
  return null;
}

function asCite(cite: Cite | undefined): Cite | undefined {
  if (!cite) return undefined;
  const page =
    typeof cite.page === "number" && Number.isInteger(cite.page) && cite.page > 0 ? cite.page : null;
  return {
    page,
    quote: typeof cite.quote === "string" ? cite.quote : undefined,
    verified: cite.verified === true,
  };
}

function keptText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  return value;
}

function asFields(raw: unknown): LessonField[] {
  if (!Array.isArray(raw)) return [];
  const fields: LessonField[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const row = item as { label?: unknown; value?: unknown; cite?: Cite };
    const label = keptText(row.label);
    const value = keptText(row.value);
    if (label == null || value == null) continue;
    fields.push({ label, value, cite: asCite(row.cite) });
  }
  return fields;
}

function asConfusions(raw: unknown): LessonConfusion[] {
  if (!Array.isArray(raw)) return [];
  const rows: LessonConfusion[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const row = item as { vs?: unknown; tip?: unknown };
    const vs = keptText(row.vs);
    const tip = keptText(row.tip);
    if (vs == null || tip == null) continue;
    rows.push({ vs, tip });
  }
  return rows;
}

function asAtoms(raw: unknown): LessonAtom[] {
  if (!Array.isArray(raw)) return [];
  const atoms: LessonAtom[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const row = item as { id?: unknown; prompt?: unknown; answer?: unknown; cite?: Cite };
    const id = keptText(row.id);
    const prompt = keptText(row.prompt);
    const answer = keptText(row.answer);
    if (id == null || prompt == null || answer == null) continue;
    atoms.push({ id, prompt, answer, cite: asCite(row.cite) });
  }
  return atoms;
}

/** 印刷页落在多章交界时，归开始页更靠后的那章。不要求已经有 blocks。 */
function matchingChapter(printed: number, configs: ChapterConfig[]): { id: string } | null {
  let best: { id: string; start: number } | null = null;
  for (const cfg of configs) {
    const range = configPrintedRange(cfg.physicalStart, cfg.physicalEnd, cfg.pageOffset);
    if (!range || printed < range.start || printed > range.end) continue;
    if (!best || range.start >= best.start) best = { id: cfg.id, start: range.start };
  }
  return best ? { id: best.id } : null;
}

/** 印刷页落在多章交界时，归开始页更靠后的那章。该章没有 blocks 则不能进。 */
function chapterForPrinted(printed: number, configs: ChapterConfig[]): string | null {
  const match = matchingChapter(printed, configs);
  if (!match) return null;
  if (blockCountOf(readBlocks(match.id)) < 1) return null;
  return match.id;
}

function tocNav(entries: TocEntry[], configs: ChapterConfig[]): LessonNavChapter[] {
  return entries.map((entry) => {
    const id = `toc-${entry.slot}`;
    if (entry.printed == null) {
      return { id, title: entry.title, enterable: false, note: "这一行没有印刷页码", printed: null };
    }
    const lessonChapterId = chapterForPrinted(entry.printed, configs);
    if (!lessonChapterId) {
      const bounded = matchingChapter(entry.printed, configs);
      return {
        id,
        title: entry.title,
        enterable: false,
        note: bounded
          ? "章界已从目录写下，原文还没有解析。"
          : "这一章还没有解析",
        printed: entry.printed,
      };
    }
    return {
      id,
      title: entry.title,
      enterable: true,
      lessonChapterId,
      printed: entry.printed,
    };
  });
}

/**
 * 已写出 blocks 的章：文件里真实出现的印刷页 → 配置章 id。
 * 同一印刷页落在多章时，开始页更靠后的章覆盖先前的。没有 blocks 的章不入表。
 */
export function chapterByPrintedPage(bookId: string): Record<number, string> {
  if (!isId(bookId)) return {};
  const book = loadBooks().find((b) => b.id === bookId);
  if (!book) return {};
  const configs = loadChapters().filter((c) => book.chapterIds.includes(c.id));
  const rows: { id: string; start: number; pages: number[] }[] = [];
  for (const cfg of configs) {
    const doc = readBlocks(cfg.id);
    if (blockCountOf(doc) < 1) continue;
    const range = configPrintedRange(cfg.physicalStart, cfg.physicalEnd, cfg.pageOffset);
    rows.push({
      id: cfg.id,
      start: range?.start ?? 0,
      pages: pagePairs(doc).pages.map((p) => p.printed),
    });
  }
  rows.sort((a, b) => a.start - b.start);
  const out: Record<number, string> = {};
  for (const row of rows) {
    for (const printed of row.pages) out[printed] = row.id;
  }
  return out;
}

export function chapterByPrintedPageForBooks(bookIds: string[]): Record<string, Record<number, string>> {
  const out: Record<string, Record<number, string>> = {};
  for (const id of bookIds) out[id] = chapterByPrintedPage(id);
  return out;
}

export function lessonNavForBook(bookId: string): LessonNavChapter[] {
  if (!isId(bookId)) return [];
  const book = loadBooks().find((b) => b.id === bookId);
  if (!book) return [];
  const configs = loadChapters().filter((c) => book.chapterIds.includes(c.id));
  const toc = loadToc(bookId);
  if (toc.status === "ready") return tocNav(toc.entries, configs);
  const byId = new Map(configs.map((c) => [c.id, c]));
  return book.chapterIds.map((id) => {
    const cfg = byId.get(id);
    if (!cfg) {
      return { id, title: id, enterable: false, note: "章配置里没有这一章" };
    }
    const count = blockCountOf(readBlocks(id));
    if (count < 1) {
      return { id, title: cfg.title, enterable: false, note: "这一章还没有解析" };
    }
    return { id, title: cfg.title, enterable: true };
  });
}

function factLines(input: {
  physicalStart: number;
  physicalEnd: number;
  pageOffset: number;
  configPrinted: { start: number; end: number } | null;
  blockCount: number;
  filePages: LessonPageRef[];
  pagesMatchConfig: boolean;
  physicalConflict: boolean;
  cardCount: number;
  pdfRel: string | null;
}): string[] {
  const printed = input.configPrinted
    ? `印刷页按「物理页 − pageOffset」是 p.${input.configPrinted.start}–p.${input.configPrinted.end}。`
    : "按「物理页 − pageOffset」换算不出正的印刷页区间。";
  const lines = [
    `章配置：PDF 物理页 ${input.physicalStart}–${input.physicalEnd}，pageOffset ${input.pageOffset}。${printed}`,
    input.blockCount > 0
      ? `blocks：已写出 ${input.blockCount} 条。文件里的页是 ${formatFilePages(input.filePages)}。`
      : "blocks：还没有写出。",
    `实体卡：${input.cardCount} 张。`,
  ];
  if (input.blockCount > 0 && !input.pagesMatchConfig) {
    lines.push("文件里的印刷页和章配置换算出的区间不一致。上面两句各自保留。");
  }
  if (input.physicalConflict) {
    lines.push("同一印刷页在文件里对应了不同的物理页。原图用先出现的那一张。");
  }
  lines.push(
    input.pdfRel
      ? `原图文件：${input.pdfRel}。`
      : "配置里的 PDF 不在磁盘上，这一页的原图渲染不了。",
  );
  return lines;
}

export function loadLesson(bookId: string | undefined, chapterId: string | undefined): LessonLoad {
  if (!bookId || !chapterId) return { status: "need-choice" };
  if (!isId(bookId) || !isId(chapterId)) return { status: "no-book" };
  const book = loadBooks().find((b) => b.id === bookId);
  if (!book) return { status: "no-book" };
  if (!book.chapterIds.includes(chapterId)) return { status: "no-chapter" };
  const cfg = loadChapters().find((c) => c.id === chapterId);
  if (!cfg) return { status: "no-chapter" };
  const doc = readBlocks(chapterId);
  const blockCount = blockCountOf(doc);
  if (blockCount < 1) return { status: "unparsed", title: cfg.title };
  const { pages, physicalConflict } = pagePairs(doc);
  const configPrinted = configPrintedRange(cfg.physicalStart, cfg.physicalEnd, cfg.pageOffset);
  const cards = loadCards({ bookId, chapterId });
  const points: LessonPoint[] = cards.map((card) => ({
    id: card.id,
    name: card.name_zh,
    line: typeof card.one_liner === "string" ? card.one_liner : "",
    cite: asCite(card.cites.find((c) => c.page != null) ?? card.cites[0]),
    fields: asFields(card.fields),
    confusions: asConfusions(card.confusions),
    atoms: asAtoms(card.atoms),
  }));
  const pdfRel = resolveLessonPdfRel(
    book.source,
    typeof doc?.source === "string" ? doc.source : undefined,
  );
  const lesson: LessonReady = {
    bookId: book.id,
    bookTitle: book.title,
    chapterId: cfg.id,
    title: cfg.title,
    physicalStart: cfg.physicalStart,
    physicalEnd: cfg.physicalEnd,
    pageOffset: cfg.pageOffset,
    configPrinted,
    blockCount,
    filePages: pages,
    pagesMatchConfig: pagesMatch(configPrinted, pages),
    physicalConflict,
    cardCount: cards.length,
    points,
    pdfRel,
    facts: [],
  };
  lesson.facts = factLines(lesson);
  return { status: "ready", lesson };
}

/** 只渲染这一章 blocks 里已经出现的物理页。别的章的页码在这里不成立。 */
export function lessonPdfForPhysical(
  bookId: string,
  chapterId: string,
  physical: number,
): { absPath: string } | null {
  if (!isId(bookId) || !isId(chapterId)) return null;
  if (!Number.isInteger(physical) || physical < 1) return null;
  const book = loadBooks().find((b) => b.id === bookId);
  if (!book || !book.chapterIds.includes(chapterId)) return null;
  const cfg = loadChapters().find((c) => c.id === chapterId);
  if (!cfg) return null;
  const doc = readBlocks(chapterId);
  if (blockCountOf(doc) < 1) return null;
  const { pages } = pagePairs(doc);
  if (!pages.some((p) => p.physical === physical)) return null;
  const pdfRel = resolveLessonPdfRel(
    book.source,
    typeof doc?.source === "string" ? doc.source : undefined,
  );
  if (!pdfRel) return null;
  const absPath = path.resolve(repoRoot(), pdfRel);
  if (!insideRepo(absPath)) return null;
  return { absPath };
}

export function selectLessonPage(
  pages: LessonPageRef[],
  requested: number | null,
): { current: LessonPageRef; rejected: number | null } | null {
  const first = pages[0];
  if (!first) return null;
  if (requested == null) return { current: first, rejected: null };
  const found = pages.find((p) => p.printed === requested);
  if (!found) return { current: first, rejected: requested };
  return { current: found, rejected: null };
}

export type LessonPointSelection =
  | { status: "chapter" }
  | { status: "missing" }
  | {
      status: "ready";
      point: LessonPoint;
      prev: LessonPoint | null;
      next: LessonPoint | null;
      /** 引用印刷页在本章 filePages 里才有。对不上不拿章首页顶。 */
      page: LessonPageRef | null;
    };

/** 没有 point 查询就是章入口。id 不在本章知识点里则 missing，不回落到章首页。 */
export function selectLessonPoint(
  points: LessonPoint[],
  filePages: LessonPageRef[],
  pointId: string | undefined,
): LessonPointSelection {
  if (pointId == null || pointId === "") return { status: "chapter" };
  const index = points.findIndex((p) => p.id === pointId);
  if (index < 0) return { status: "missing" };
  const point = points[index]!;
  const printed = point.cite?.page;
  const page =
    typeof printed === "number" ? (filePages.find((p) => p.printed === printed) ?? null) : null;
  return {
    status: "ready",
    point,
    prev: index > 0 ? points[index - 1]! : null,
    next: index + 1 < points.length ? points[index + 1]! : null,
    page,
  };
}
