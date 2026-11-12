/**
 * 课题记录：标题、短材料正文、所属用户。
 * 旧记录如果只有 materialPath，仍按仓库相对路径去读文件。
 * 回答写在旁边的 `<id>.answer.json`，不进这条记录。
 * 没有记录时页面只留创建入口。没有 "use client"。
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";

const ID_RE = /^[a-f0-9]{32}$/;
export const TOPIC_MATERIAL_BYTES = 64 * 1024;

export type TopicRecord = {
  id: string;
  title: string;
  userId: string;
  material: string | null;
  materialPath: string | null;
};

function parseTopic(row: Record<string, unknown>, expectedId?: string): TopicRecord | null {
  if (typeof row.id !== "string" || typeof row.title !== "string" || typeof row.userId !== "string") return null;
  if (!ID_RE.test(row.id) || !ID_RE.test(row.userId)) return null;
  if (expectedId && row.id !== expectedId) return null;
  const material = typeof row.material === "string" && row.material.trim() ? row.material : null;
  const materialPath = typeof row.materialPath === "string" && row.materialPath.trim() ? row.materialPath : null;
  if (!material && !materialPath) return null;
  return { id: row.id, title: row.title, userId: row.userId, material, materialPath };
}

function topicsDir(): string | null {
  const root = path.resolve(repoRoot());
  const dir = path.resolve(root, "data", "topics");
  return dir.startsWith(root + path.sep) ? dir : null;
}

export function listTopics(userId: string): TopicRecord[] | null {
  if (!ID_RE.test(userId)) return [];
  const dir = topicsDir();
  if (!dir || !fs.existsSync(dir)) return [];
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return null;
  }
  const topics: TopicRecord[] = [];
  for (const name of names) {
    if (!/^[a-f0-9]{32}\.json$/.test(name)) continue;
    const file = path.resolve(dir, name);
    if (!file.startsWith(dir + path.sep)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return null;
    }
    if (parsed === null || typeof parsed !== "object") return null;
    const topic = parseTopic(parsed as Record<string, unknown>);
    if (!topic) return null;
    if (topic.userId === userId) topics.push(topic);
  }
  topics.sort((a, b) => a.title.localeCompare(b.title, "zh"));
  return topics;
}

export function readTopic(id: string): TopicRecord | "bad" | null {
  if (!ID_RE.test(id)) return null;
  const dir = topicsDir();
  if (!dir) return null;
  const file = path.resolve(dir, `${id}.json`);
  if (!file.startsWith(dir + path.sep)) return null;
  if (!fs.existsSync(file)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return "bad";
  }
  if (parsed === null || typeof parsed !== "object") return "bad";
  const topic = parseTopic(parsed as Record<string, unknown>, id);
  return topic ?? "bad";
}

export function createTopic(userId: string, title: string, material: string): TopicRecord | "too-long" | null {
  if (!ID_RE.test(userId)) return null;
  const trimmed = title.trim();
  const text = material.trim();
  if (trimmed.length < 1 || trimmed.length > 80 || text.length < 1) return null;
  if (Buffer.byteLength(text, "utf8") > TOPIC_MATERIAL_BYTES) return "too-long";
  const dir = topicsDir();
  if (!dir) return null;
  const id = crypto.randomBytes(16).toString("hex");
  const record = { id, title: trimmed, material: text, userId };
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.resolve(dir, `${id}.json`);
    if (!file.startsWith(dir + path.sep)) return null;
    fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
    return { ...record, materialPath: null };
  } catch {
    return null;
  }
}
