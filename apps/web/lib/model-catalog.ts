/**
 * 服务端模型菜单。只交出「请求 id 已核对，且对应环境变量里有钥匙」的档。
 * 不返回钥匙。未核对的档即使有钥匙也不出现。没有 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";

const STYLE_IDS = ["default", "adapt", "en"] as const;

export type LessonStyleId = (typeof STYLE_IDS)[number];

export type ModelMenuItem = { id: string; label: string };

export type StyleMenuItem = { id: LessonStyleId; label: string };

export type ResolvedModel = {
  id: string;
  label: string;
  requestId: string;
  baseURL: string;
  apiKey: string;
};

type ModelRow = {
  id: string;
  label: string;
  env: string;
  requestId: string | null;
  verified: boolean;
  baseURL: string;
};

type Catalog = { models: ModelRow[]; styles: StyleMenuItem[] };

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function isStyleId(value: string): value is LessonStyleId {
  return (STYLE_IDS as readonly string[]).includes(value);
}

function loadCatalog(): Catalog | null {
  const file = path.resolve(repoRoot(), "config", "models.json");
  if (!insideRepo(file) || !fs.existsSync(file)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object") return null;
  const doc = parsed as Record<string, unknown>;
  if (!Array.isArray(doc.models) || !Array.isArray(doc.styles)) return null;
  const models: ModelRow[] = [];
  for (const item of doc.models) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.label !== "string" || typeof row.env !== "string") return null;
    if (typeof row.baseURL !== "string" || !row.baseURL.startsWith("https://")) return null;
    if (typeof row.verified !== "boolean") return null;
    if (row.requestId !== null && typeof row.requestId !== "string") return null;
    models.push({
      id: row.id,
      label: row.label,
      env: row.env,
      requestId: row.requestId,
      verified: row.verified,
      baseURL: row.baseURL,
    });
  }
  const styles: StyleMenuItem[] = [];
  for (const item of doc.styles) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.label !== "string" || !isStyleId(row.id)) return null;
    styles.push({ id: row.id, label: row.label });
  }
  if (styles.length !== STYLE_IDS.length) return null;
  return { models, styles };
}

function keyOf(env: Record<string, string | undefined>, name: string): string | null {
  const value = (env[name] ?? "").trim();
  return value ? value : null;
}

export function listStyles(): StyleMenuItem[] {
  return loadCatalog()?.styles ?? [];
}

export function listModelMenu(env: Record<string, string | undefined> = process.env): ModelMenuItem[] {
  const catalog = loadCatalog();
  if (!catalog) return [];
  return catalog.models
    .filter((row) => row.verified && row.requestId && keyOf(env, row.env))
    .map((row) => ({ id: row.id, label: row.label }));
}

/** 只给服务端生成用。页面不要调用。对不上或没有钥匙时返回 null，不换另一档。 */
export function resolveModel(
  modelId: string,
  env: Record<string, string | undefined> = process.env,
): ResolvedModel | null {
  const catalog = loadCatalog();
  const row = catalog?.models.find((item) => item.id === modelId);
  if (!row || !row.verified || !row.requestId) return null;
  const apiKey = keyOf(env, row.env);
  if (!apiKey) return null;
  return { id: row.id, label: row.label, requestId: row.requestId, baseURL: row.baseURL, apiKey };
}
