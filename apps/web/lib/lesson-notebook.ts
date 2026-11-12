/**
 * 便携笔记本只保存这篇讲义里已经有的句子 id。
 * 句子不在讲义里就不能写入。没有 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";

const USER_RE = /^[a-f0-9]{32}$/;
const POINT_RE = /^[\w-]{2,64}$/;

export type NotebookRecord = { userId: string; pointId: string; sentenceIds: string[] };

function notebookFile(userId: string, pointId: string): string | null {
  if (!USER_RE.test(userId) || !POINT_RE.test(pointId)) return null;
  const root = path.resolve(repoRoot());
  const file = path.resolve(root, "data", "notebooks", userId, `${pointId}.json`);
  return file.startsWith(root + path.sep) ? file : null;
}

export function readNotebook(userId: string, pointId: string): NotebookRecord | null {
  const file = notebookFile(userId, pointId);
  if (!file) return null;
  if (!fs.existsSync(/*turbopackIgnore: true*/ file)) return { userId, pointId, sentenceIds: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8"));
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object") return null;
  const row = parsed as Record<string, unknown>;
  if (row.userId !== userId || row.pointId !== pointId || !Array.isArray(row.sentenceIds)) return null;
  if (!row.sentenceIds.every((id) => typeof id === "string")) return null;
  return { userId, pointId, sentenceIds: row.sentenceIds };
}

export function toggleNotebookSentence(
  userId: string,
  pointId: string,
  sentenceId: string,
  allowed: readonly string[],
): NotebookRecord | null {
  if (!allowed.includes(sentenceId)) return null;
  const current = readNotebook(userId, pointId);
  const file = notebookFile(userId, pointId);
  if (!current || !file) return null;
  const sentenceIds = current.sentenceIds.includes(sentenceId)
    ? current.sentenceIds.filter((id) => id !== sentenceId)
    : current.sentenceIds.concat(sentenceId).filter((id) => allowed.includes(id));
  const next = { userId, pointId, sentenceIds };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(/*turbopackIgnore: true*/ file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
    return next;
  } catch {
    return null;
  }
}
