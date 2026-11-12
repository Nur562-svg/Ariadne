/**
 * 本机账号。密码只存 scrypt 哈希。会话是不透明令牌，调用方放进 HttpOnly cookie。
 * 不造名为「试用用户」的账号。钥匙不在这个文件里。没有 "use client"。
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./entities-io.ts";
import { postSignupGrant } from "./credits-ledger.ts";
import { listStyles, type LessonStyleId } from "./model-catalog.ts";

const USER_RE = /^[a-f0-9]{32}$/;
const TOKEN_RE = /^[a-f0-9]{64}$/;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export type PublicUser = {
  id: string;
  name: string;
  style: LessonStyleId;
  modelId: string | null;
};

type StoredUser = PublicUser & {
  passwordSalt: string;
  passwordHash: string;
  createdAt: number;
};

type SessionRow = { token: string; userId: string; expiresAt: number };

type InviteRow = {
  token: string;
  inviterId: string;
  createdAt: number;
  acceptedBy: string | null;
};

function insideRepo(abs: string): boolean {
  const root = path.resolve(repoRoot());
  const resolved = path.resolve(abs);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function accountDir(): string | null {
  const dir = path.resolve(repoRoot(), "data", "account");
  return insideRepo(dir) ? dir : null;
}

function accountFile(name: string): string | null {
  const dir = accountDir();
  if (!dir || !/^[\w.-]+$/.test(name)) return null;
  const file = path.resolve(dir, name);
  return insideRepo(file) ? file : null;
}

function readJson(file: string): unknown {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

function writeJson(file: string, value: unknown): boolean {
  const dir = path.dirname(file);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

function styles(): Set<string> {
  return new Set(listStyles().map((item) => item.id));
}

function asStyle(value: unknown): LessonStyleId | null {
  if (typeof value !== "string" || !styles().has(value)) return null;
  return value as LessonStyleId;
}

function readUsers(): StoredUser[] | null {
  const file = accountFile("users.json");
  if (!file) return null;
  const parsed = readJson(file);
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (parsed === null || typeof parsed !== "object" || !Array.isArray((parsed as { users?: unknown }).users)) {
    return null;
  }
  const users: StoredUser[] = [];
  for (const item of (parsed as { users: unknown[] }).users) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const style = asStyle(row.style);
    if (
      typeof row.id !== "string" ||
      !USER_RE.test(row.id) ||
      typeof row.name !== "string" ||
      typeof row.passwordSalt !== "string" ||
      typeof row.passwordHash !== "string" ||
      style === null ||
      (row.modelId !== null && typeof row.modelId !== "string") ||
      typeof row.createdAt !== "number"
    ) {
      return null;
    }
    users.push({
      id: row.id,
      name: row.name,
      passwordSalt: row.passwordSalt,
      passwordHash: row.passwordHash,
      style,
      modelId: row.modelId,
      createdAt: row.createdAt,
    });
  }
  return users;
}

function writeUsers(users: StoredUser[]): boolean {
  const file = accountFile("users.json");
  if (!file) return false;
  return writeJson(file, { users });
}

function readSessions(): SessionRow[] | null {
  const file = accountFile("sessions.json");
  if (!file) return null;
  const parsed = readJson(file);
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (typeof parsed !== "object" || !Array.isArray((parsed as { sessions?: unknown }).sessions)) return null;
  const now = Date.now();
  const sessions: SessionRow[] = [];
  for (const item of (parsed as { sessions: unknown[] }).sessions) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (
      typeof row.token !== "string" ||
      !TOKEN_RE.test(row.token) ||
      typeof row.userId !== "string" ||
      !USER_RE.test(row.userId) ||
      typeof row.expiresAt !== "number"
    ) {
      return null;
    }
    if (row.expiresAt > now) sessions.push({ token: row.token, userId: row.userId, expiresAt: row.expiresAt });
  }
  return sessions;
}

function writeSessions(sessions: SessionRow[]): boolean {
  const file = accountFile("sessions.json");
  if (!file) return false;
  return writeJson(file, { sessions });
}

function publicUser(user: StoredUser): PublicUser {
  return { id: user.id, name: user.name, style: user.style, modelId: user.modelId };
}

function validName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 32) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  return trimmed !== "试用用户";
}

function validPassword(password: string): boolean {
  return password.length >= 8 && password.length <= 200 && !/[\u0000-\u001f\u007f]/.test(password);
}

function hashPassword(password: string, salt: Buffer): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function registerAccount(name: string, password: string): { status: "ok"; user: PublicUser; token: string } | { status: "invalid" | "taken" | "unreadable" } {
  if (!validName(name) || !validPassword(password)) return { status: "invalid" };
  const users = readUsers();
  if (users === null) return { status: "unreadable" };
  const trimmed = name.trim();
  if (users.some((user) => user.name === trimmed)) return { status: "taken" };
  const salt = crypto.randomBytes(16);
  const user: StoredUser = {
    id: crypto.randomBytes(16).toString("hex"),
    name: trimmed,
    passwordSalt: salt.toString("hex"),
    passwordHash: hashPassword(password, salt),
    style: "default",
    modelId: null,
    createdAt: Date.now(),
  };
  if (!writeUsers(users.concat(user))) return { status: "unreadable" };
  postSignupGrant(user.id);
  const session = openSession(user.id);
  if (!session) return { status: "unreadable" };
  return { status: "ok", user: publicUser(user), token: session };
}

export function loginAccount(name: string, password: string): { status: "ok"; user: PublicUser; token: string } | { status: "invalid" | "unreadable" } {
  if (!validPassword(password)) return { status: "invalid" };
  const users = readUsers();
  if (users === null) return { status: "unreadable" };
  const user = users.find((item) => item.name === name.trim());
  if (!user) return { status: "invalid" };
  const salt = Buffer.from(user.passwordSalt, "hex");
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return { status: "invalid" };
  const token = openSession(user.id);
  if (!token) return { status: "unreadable" };
  return { status: "ok", user: publicUser(user), token };
}

function openSession(userId: string): string | null {
  const sessions = readSessions();
  if (sessions === null) return null;
  const token = crypto.randomBytes(32).toString("hex");
  const next = sessions.concat({ token, userId, expiresAt: Date.now() + SESSION_MS });
  return writeSessions(next) ? token : null;
}

export function logoutSession(token: string | undefined): void {
  if (!token || !TOKEN_RE.test(token)) return;
  const sessions = readSessions();
  if (sessions === null) return;
  writeSessions(sessions.filter((session) => session.token !== token));
}

export function userForSession(token: string | undefined): PublicUser | null {
  if (!token || !TOKEN_RE.test(token)) return null;
  const sessions = readSessions();
  const users = readUsers();
  if (sessions === null || users === null) return null;
  const session = sessions.find((item) => item.token === token);
  if (!session) return null;
  const user = users.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}

export function updatePreference(
  userId: string,
  input: { style?: LessonStyleId; modelId?: string | null },
): PublicUser | null {
  const users = readUsers();
  if (users === null || !USER_RE.test(userId)) return null;
  const index = users.findIndex((user) => user.id === userId);
  if (index < 0) return null;
  const current = users[index];
  if (!current) return null;
  const next: StoredUser = { ...current };
  if (input.style) {
    if (!styles().has(input.style)) return null;
    next.style = input.style;
  }
  if (input.modelId !== undefined) next.modelId = input.modelId;
  users[index] = next;
  if (!writeUsers(users)) return null;
  return publicUser(next);
}

function readInvites(): InviteRow[] | null {
  const file = accountFile("invites.json");
  if (!file) return null;
  const parsed = readJson(file);
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (typeof parsed !== "object" || !Array.isArray((parsed as { invites?: unknown }).invites)) return null;
  const invites: InviteRow[] = [];
  for (const item of (parsed as { invites: unknown[] }).invites) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (
      typeof row.token !== "string" ||
      !TOKEN_RE.test(row.token) ||
      typeof row.inviterId !== "string" ||
      typeof row.createdAt !== "number" ||
      (row.acceptedBy !== null && typeof row.acceptedBy !== "string")
    ) {
      return null;
    }
    invites.push({
      token: row.token,
      inviterId: row.inviterId,
      createdAt: row.createdAt,
      acceptedBy: row.acceptedBy,
    });
  }
  return invites;
}

export function createInvite(inviterId: string): { token: string } | null {
  if (!USER_RE.test(inviterId)) return null;
  const invites = readInvites();
  const file = accountFile("invites.json");
  if (invites === null || !file) return null;
  const token = crypto.randomBytes(32).toString("hex");
  const next = invites.concat({ token, inviterId, createdAt: Date.now(), acceptedBy: null });
  return writeJson(file, { invites: next }) ? { token } : null;
}

export function acceptInvite(token: string, userId: string): "ok" | "missing" | "used" | "self" | "unreadable" {
  if (!TOKEN_RE.test(token) || !USER_RE.test(userId)) return "missing";
  const invites = readInvites();
  const file = accountFile("invites.json");
  if (invites === null || !file) return "unreadable";
  const index = invites.findIndex((invite) => invite.token === token);
  if (index < 0) return "missing";
  const invite = invites[index];
  if (!invite) return "missing";
  if (invite.acceptedBy === userId) return "ok";
  if (invite.acceptedBy) return "used";
  if (invite.inviterId === userId) return "self";
  invites[index] = { ...invite, acceptedBy: userId };
  return writeJson(file, { invites }) ? "ok" : "unreadable";
}

export const SESSION_COOKIE = "ariadne_session";
export const SESSION_MAX_AGE = Math.floor(SESSION_MS / 1000);
