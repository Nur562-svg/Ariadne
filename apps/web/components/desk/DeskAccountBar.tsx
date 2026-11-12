"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { STUDY_STORE_KEY } from "@/lib/study-types";

function gradedCount(): number {
  try {
    const raw = window.localStorage.getItem(STUDY_STORE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return 0;
    return Object.keys(parsed).length;
  } catch {
    return 0;
  }
}

export default function DeskAccountBar({
  name,
  balance,
  balanceState,
  parsedChapters,
  cards,
}: {
  name: string | null;
  balance: number | null;
  balanceState: "anonymous" | "ok" | "unreadable";
  parsedChapters: number;
  cards: number;
}) {
  const graded = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      return () => window.removeEventListener("storage", onStoreChange);
    },
    gradedCount,
    () => 0,
  );
  const router = useRouter();
  const [invitePath, setInvitePath] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");

  async function invite() {
    const res = await fetch("/api/account/invite", { method: "POST" });
    const body = (await res.json()) as { ok?: boolean; path?: string; message?: string };
    if (!body.ok || !body.path) {
      setInviteMessage(body.message ?? "邀请没有写成。");
      return;
    }
    setInvitePath(body.path);
    setInviteMessage("");
  }

  async function logout() {
    const res = await fetch("/api/account/logout", { method: "POST" });
    if (!res.ok) return;
    router.replace("/login");
  }

  return (
    <div className="flex min-w-0 items-center gap-4 text-sm">
      {name ? <span className="max-w-48 truncate text-foreground">{name}</span> : null}
      {name ? (
        <button
          type="button"
          onClick={logout}
          className="shrink-0 text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
        >
          退出
        </button>
      ) : null}
      {balanceState === "ok" && balance !== null ? (
        <p className="truncate text-foreground">
          <span className="mono">{balance}</span>
          <span className="ml-2 text-muted">临时计价</span>
        </p>
      ) : null}
      {balanceState === "unreadable" ? <p className="text-status-warn">账本读不出来。</p> : null}
      {name ? (
        <button type="button" onClick={invite} className="text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar">
          邀请好友
        </button>
      ) : null}
      {invitePath ? <span className="mono truncate text-xs text-muted">{invitePath}</span> : null}
      {inviteMessage ? <span className="text-status-warn">{inviteMessage}</span> : null}
      <p className="truncate text-muted">
        已解析 {parsedChapters} 章 · 卡片 {cards} · 已评 {graded}
      </p>
    </div>
  );
}
