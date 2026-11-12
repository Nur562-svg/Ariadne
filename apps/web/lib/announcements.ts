/**
 * 首页公告。文件是数组。空数组就由页面写「还没有公告。」
 * 不抄别的产品的日期。没有 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";

export type Announcement = { title: string; body: string };

export function loadAnnouncements(): Announcement[] | null {
  const file = path.resolve(repoRoot(), "data", "home", "announcements.json");
  const root = path.resolve(repoRoot());
  if (!(file === root || file.startsWith(root + path.sep)) || !fs.existsSync(file)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const items: Announcement[] = [];
  for (const item of parsed) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (typeof row.title !== "string" || typeof row.body !== "string") return null;
    if (row.title.trim() === "" || row.body.trim() === "") return null;
    items.push({ title: row.title, body: row.body });
  }
  return items;
}
