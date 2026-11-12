/**
 * 临时积分账本。规则只读 config/credits.json，流水只追加到 data/credits/<userId>.jsonl。
 * 余额是这些行的合计。同一幂等键再提交返回原记录，不加第二次。
 * 本机 OCR 记 0。失败且没有可用结果记 0，仍写一条。余额不够就拒绝，不换模型。
 * 删书不退：这里没有退款动作。开户赠送只读配置，不在页面里写数字。
 * 钥匙和价目不进这个模块的返回值。无 "use client"。
 */

import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";

const USER_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
const MODEL_RE = /^[\w.-]{1,80}$/;
const ACTIONS = ["toc", "extract", "lecture", "practice", "style-rewrite", "ocr", "grant"] as const;

export type CreditAction = (typeof ACTIONS)[number];

export type CreditLine = {
  ts: number;
  action: CreditAction;
  model: string | null;
  input: number | null;
  output: number | null;
  points: number;
  idempotencyKey: string;
  ok: boolean;
};

export type CreditPostInput = {
  userId: string;
  action: Exclude<CreditAction, "grant">;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  usable: boolean;
  pages?: number;
  idempotencyKey: string;
};

export type CreditPostResult =
  | { status: "appended" | "replay"; line: CreditLine; balance: number }
  | { status: "rejected"; reason: "insufficient"; balance: number; cost: number; shortfall: number }
  | { status: "none"; balance: number }
  | { status: "invalid" }
  | { status: "no-rules" }
  | { status: "unreadable" }
  | { status: "busy" };

type CreditRules = {
  signupGrant: number;
  outputMultiplier: number;
  divisor: number;
  minimum: number;
  fallback: {
    toc: number;
    extractPages: number;
    extractPoints: number;
    lecture: number;
    practice: number;
    styleRewrite: number;
  };
};

type UsageInput = {
  action: Exclude<CreditAction, "grant">;
  inputTokens: number | null;
  outputTokens: number | null;
  usable: boolean;
  pages?: number;
};

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return isSafeInt(value) && value >= 0;
}

function product(left: number, right: number): number | null {
  if (right !== 0 && left > Math.floor(Number.MAX_SAFE_INTEGER / right)) return null;
  return left * right;
}

function ceilDiv(numerator: number, denominator: number): number | null {
  if (denominator < 1) return null;
  const bumped = numerator > Number.MAX_SAFE_INTEGER - (denominator - 1)
    ? null
    : numerator + (denominator - 1);
  if (bumped === null) return null;
  return Math.floor(bumped / denominator);
}

function creditsDir(): string | null {
  const dir = path.resolve(repoRoot(), "data", "credits");
  return insideRepo(dir) ? dir : null;
}

function ledgerPath(userId: string): string | null {
  if (!USER_RE.test(userId)) return null;
  const dir = creditsDir();
  if (dir === null) return null;
  const file = path.resolve(dir, `${userId}.jsonl`);
  return insideRepo(file) ? file : null;
}

function loadRules(): CreditRules | null {
  const file = path.resolve(repoRoot(), "config", "credits.json");
  if (!insideRepo(file) || !fs.existsSync(file)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object") return null;
  const doc = parsed as Record<string, unknown>;
  const usage = doc.usage;
  const fallback = doc.fallback;
  if (usage === null || typeof usage !== "object" || fallback === null || typeof fallback !== "object") {
    return null;
  }
  const used = usage as Record<string, unknown>;
  const flat = fallback as Record<string, unknown>;
  const signupGrant = doc.signupGrant;
  const outputMultiplier = used.outputMultiplier;
  const divisor = used.divisor;
  const minimum = used.minimum;
  const toc = flat.toc;
  const extractPages = flat.extractPages;
  const extractPoints = flat.extractPoints;
  const lecture = flat.lecture;
  const practice = flat.practice;
  const styleRewrite = flat.styleRewrite;
  if (
    !isNonNegativeInt(signupGrant) ||
    !isNonNegativeInt(outputMultiplier) ||
    outputMultiplier < 1 ||
    !isNonNegativeInt(divisor) ||
    divisor < 1 ||
    !isNonNegativeInt(minimum) ||
    minimum < 1 ||
    !isNonNegativeInt(toc) ||
    !isNonNegativeInt(extractPages) ||
    extractPages < 1 ||
    !isNonNegativeInt(extractPoints) ||
    !isNonNegativeInt(lecture) ||
    !isNonNegativeInt(practice) ||
    !isNonNegativeInt(styleRewrite)
  ) {
    return null;
  }
  return {
    signupGrant,
    outputMultiplier,
    divisor,
    minimum,
    fallback: { toc, extractPages, extractPoints, lecture, practice, styleRewrite },
  };
}

function quoteCost(rules: CreditRules, input: UsageInput): number | null {
  if (input.action === "ocr" || !input.usable) return 0;
  const inputTokens = input.inputTokens;
  const outputTokens = input.outputTokens;
  const hasUsage = inputTokens !== null || outputTokens !== null;
  if (hasUsage) {
    if (!isNonNegativeInt(inputTokens) || !isNonNegativeInt(outputTokens)) return null;
    const weightedOutput = product(outputTokens, rules.outputMultiplier);
    if (weightedOutput === null || inputTokens > Number.MAX_SAFE_INTEGER - weightedOutput) return null;
    const weighted = inputTokens + weightedOutput;
    const raw = ceilDiv(weighted, rules.divisor);
    if (raw === null) return null;
    return Math.max(rules.minimum, raw);
  }
  if (input.action === "toc") return rules.fallback.toc;
  if (input.action === "lecture") return rules.fallback.lecture;
  if (input.action === "practice") return rules.fallback.practice;
  if (input.action === "style-rewrite") return rules.fallback.styleRewrite;
  if (input.action === "extract") {
    if (!isNonNegativeInt(input.pages)) return null;
    const blocks = ceilDiv(input.pages, rules.fallback.extractPages);
    if (blocks === null) return null;
    return product(blocks, rules.fallback.extractPoints);
  }
  return null;
}

function isAction(value: unknown): value is CreditAction {
  return typeof value === "string" && (ACTIONS as readonly string[]).includes(value);
}

function parseLine(raw: string): CreditLine | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const row = parsed as Record<string, unknown>;
  const keys = Object.keys(row);
  if (keys.length !== 8) return null;
  const ts = row.ts;
  const action = row.action;
  const model = row.model;
  const input = row.input;
  const output = row.output;
  const points = row.points;
  const idempotencyKey = row.idempotencyKey;
  const ok = row.ok;
  if (!isSafeInt(ts) || ts < 0 || !isAction(action)) return null;
  if (model !== null && (typeof model !== "string" || !MODEL_RE.test(model))) return null;
  if (input !== null && !isNonNegativeInt(input)) return null;
  if (output !== null && !isNonNegativeInt(output)) return null;
  if (!isSafeInt(points) || typeof idempotencyKey !== "string" || !KEY_RE.test(idempotencyKey)) return null;
  if (typeof ok !== "boolean") return null;
  return { ts, action, model, input, output, points, idempotencyKey, ok };
}

function readLedger(file: string): CreditLine[] | null {
  if (!fs.existsSync(file)) return [];
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
  if (text === "") return [];
  const rows = text.split("\n");
  if (text.endsWith("\n")) rows.pop();
  const lines: CreditLine[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row === "") return null;
    const line = parseLine(row);
    if (line === null || seen.has(line.idempotencyKey)) return null;
    seen.add(line.idempotencyKey);
    lines.push(line);
  }
  return lines;
}

function balanceOf(lines: CreditLine[]): number | null {
  let balance = 0;
  for (const line of lines) {
    if (line.points > 0 && balance > Number.MAX_SAFE_INTEGER - line.points) return null;
    if (line.points < 0 && balance < Number.MIN_SAFE_INTEGER - line.points) return null;
    balance += line.points;
  }
  return balance;
}

function sleepSync(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* 锁被占用时短等，避免引入依赖。 */
  }
}

function acquireLock(lockPath: string): number | null {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      return fs.openSync(lockPath, "wx", 0o600);
    } catch (error) {
      const code = error instanceof Error && "code" in error ? error.code : "";
      if (code !== "EEXIST") return null;
      try {
        const stale = Date.now() - fs.statSync(lockPath).mtimeMs > 5000;
        if (stale) fs.unlinkSync(lockPath);
      } catch {
        return null;
      }
      sleepSync(25);
    }
  }
  return null;
}

function appendLine(file: string, line: CreditLine): boolean {
  try {
    const fd = fs.openSync(file, "a", 0o600);
    try {
      fs.writeSync(fd, `${JSON.stringify(line)}\n`);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    return true;
  } catch {
    return false;
  }
}

function modelOf(model: string | null): string | null | undefined {
  if (model === null) return null;
  return MODEL_RE.test(model) ? model : undefined;
}

function commit(userId: string, apply: (lines: CreditLine[]) => CreditPostResult): CreditPostResult {
  const file = ledgerPath(userId);
  const dir = creditsDir();
  if (file === null || dir === null) return { status: "invalid" };
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = acquireLock(path.join(dir, `.${userId}.lock`));
  if (lock === null) return { status: "busy" };
  try {
    const lines = readLedger(file);
    if (lines === null) return { status: "unreadable" };
    return apply(lines);
  } finally {
    fs.closeSync(lock);
    try {
      fs.unlinkSync(path.join(dir, `.${userId}.lock`));
    } catch {
      /* 锁文件留着也会在五秒后视为过期。 */
    }
  }
}

function finish(
  file: string,
  lines: CreditLine[],
  line: CreditLine,
): CreditPostResult {
  const next = lines.concat(line);
  const balance = balanceOf(next);
  if (balance === null || !appendLine(file, line)) return { status: "unreadable" };
  return { status: "appended", line, balance };
}

export function postCredit(input: CreditPostInput): CreditPostResult {
  const model = modelOf(input.model);
  if (model === undefined || !KEY_RE.test(input.idempotencyKey) || typeof input.usable !== "boolean") {
    return { status: "invalid" };
  }
  const file = ledgerPath(input.userId);
  if (file === null) return { status: "invalid" };
  return commit(input.userId, (lines) => {
    const existing = lines.find((line) => line.idempotencyKey === input.idempotencyKey);
    const balance = balanceOf(lines);
    if (balance === null) return { status: "unreadable" };
    if (existing) return { status: "replay", line: existing, balance };
    const rules = loadRules();
    if (rules === null) return { status: "no-rules" };
    const cost = quoteCost(rules, input);
    if (cost === null) return { status: "invalid" };
    if (cost > balance) {
      return { status: "rejected", reason: "insufficient", balance, cost, shortfall: cost - balance };
    }
    const line: CreditLine = {
      ts: Date.now(),
      action: input.action,
      model,
      input: isNonNegativeInt(input.inputTokens) ? input.inputTokens : null,
      output: isNonNegativeInt(input.outputTokens) ? input.outputTokens : null,
      points: cost === 0 ? 0 : -cost,
      idempotencyKey: input.idempotencyKey,
      ok: input.usable,
    };
    return finish(file, lines, line);
  });
}

export function postSignupGrant(userId: string): CreditPostResult {
  const file = ledgerPath(userId);
  if (file === null) return { status: "invalid" };
  return commit(userId, (lines) => {
    const balance = balanceOf(lines);
    if (balance === null) return { status: "unreadable" };
    const existing = lines.find((line) => line.idempotencyKey === "signup");
    if (existing) return { status: "replay", line: existing, balance };
    const rules = loadRules();
    if (rules === null) return { status: "no-rules" };
    if (rules.signupGrant === 0) return { status: "none", balance };
    const line: CreditLine = {
      ts: Date.now(),
      action: "grant",
      model: null,
      input: null,
      output: null,
      points: rules.signupGrant,
      idempotencyKey: "signup",
      ok: true,
    };
    return finish(file, lines, line);
  });
}

export function readCreditBalance(userId: string): { status: "ok"; balance: number } | { status: "invalid" } | { status: "unreadable" } | { status: "busy" } {
  const file = ledgerPath(userId);
  const dir = creditsDir();
  if (file === null || dir === null) return { status: "invalid" };
  if (!fs.existsSync(file)) return { status: "ok", balance: 0 };
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = acquireLock(path.join(dir, `.${userId}.lock`));
  if (lock === null) return { status: "busy" };
  try {
    const lines = readLedger(file);
    if (lines === null) return { status: "unreadable" };
    const balance = balanceOf(lines);
    if (balance === null) return { status: "unreadable" };
    return { status: "ok", balance };
  } finally {
    fs.closeSync(lock);
    try {
      fs.unlinkSync(path.join(dir, `.${userId}.lock`));
    } catch {
      /* 锁文件留着也会在五秒后视为过期。 */
    }
  }
}
