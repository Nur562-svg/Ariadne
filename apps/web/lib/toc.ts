/**
 * 书桌只读目录识别结果。文件由 scripts/detect_toc.py 写成。
 * 不写 config，不写 chapters / cards。缺文件、坏文件、不足两条都不当作识别成功。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "@/lib/entities";

const ID_RE = /^[\w-]{2,64}$/;

export type TocEntry = {
  slot: number;
  title: string;
  /** 行尾没有印刷页码时为 null，不编页码。 */
  printed: number | null;
  physicalPage: number;
};

export type TocLoad =
  | { status: "missing" }
  | { status: "failed" }
  | {
      status: "ready";
      entries: TocEntry[];
      physicalStart: number;
      physicalEnd: number;
    };

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function asEntry(raw: unknown, index: number): TocEntry | null {
  if (raw === null || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const title = row.title;
  const printed = row.printed;
  const physicalPage = row.physicalPage;
  const slot = row.slot;
  if (typeof title !== "string" || title.trim() === "") return null;
  if (printed !== null && (typeof printed !== "number" || !Number.isInteger(printed) || printed < 1)) {
    return null;
  }
  if (typeof physicalPage !== "number" || !Number.isInteger(physicalPage) || physicalPage < 1) {
    return null;
  }
  if (slot !== index + 1) return null;
  return { slot, title, printed: printed === null ? null : printed, physicalPage };
}

export function loadToc(bookId: string): TocLoad {
  if (!ID_RE.test(bookId)) return { status: "missing" };
  const file = path.resolve(repoRoot(), "data", "toc", `${bookId}.toc.json`);
  if (!insideRepo(file)) return { status: "missing" };
  if (!fs.existsSync(file)) return { status: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { status: "failed" };
  }
  if (parsed === null || typeof parsed !== "object") return { status: "failed" };
  const doc = parsed as Record<string, unknown>;
  if (doc.bookId !== bookId) return { status: "failed" };
  if (doc.status !== "ready") return { status: "failed" };
  if (!Array.isArray(doc.entries) || doc.entries.length < 2) return { status: "failed" };
  const physicalStart = doc.physicalStart;
  const physicalEnd = doc.physicalEnd;
  if (
    typeof physicalStart !== "number" ||
    typeof physicalEnd !== "number" ||
    !Number.isInteger(physicalStart) ||
    !Number.isInteger(physicalEnd) ||
    physicalStart < 1 ||
    physicalEnd < physicalStart
  ) {
    return { status: "failed" };
  }
  const entries: TocEntry[] = [];
  for (let i = 0; i < doc.entries.length; i++) {
    const entry = asEntry(doc.entries[i], i);
    if (!entry) return { status: "failed" };
    entries.push(entry);
  }
  const paged = entries.filter((entry) => entry.printed != null).length;
  if (paged < 2) return { status: "failed" };
  return { status: "ready", entries, physicalStart, physicalEnd };
}
