"use client";

import { useState } from "react";

export default function LessonNotebook({
  loggedIn,
  bookId,
  chapterId,
  pointId,
  style,
  sentences,
  savedIds,
}: {
  loggedIn: boolean;
  bookId: string;
  chapterId: string;
  pointId: string;
  style: string;
  sentences: { id: string; text: string }[];
  savedIds: string[];
}) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState(savedIds);
  const [message, setMessage] = useState("");

  async function toggle(sentenceId: string) {
    const res = await fetch("/api/lesson/notebook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId, chapterId, pointId, sentenceId, style }),
    });
    const body = (await res.json()) as { ok?: boolean; sentenceIds?: string[]; message?: string };
    if (!body.ok || !body.sentenceIds) {
      setMessage(body.message ?? "没有记下。");
      return;
    }
    setIds(body.sentenceIds);
    setMessage("");
  }

  const body = (
    <div>
      <h2 className="text-sm font-semibold tracking-wide text-muted">便携笔记本</h2>
      {!loggedIn ? <p className="mt-3 text-sm leading-7 text-foreground/85">登录后才能从这篇讲义里记下句子。</p> : null}
      {loggedIn && sentences.length === 0 ? (
        <p className="mt-3 text-sm leading-7 text-foreground/85">这篇讲义里还没有可以记下的句子。</p>
      ) : null}
      {loggedIn && sentences.length > 0 ? (
        <ul className="mt-3">
          {sentences.map((sentence) => {
            const saved = ids.includes(sentence.id);
            return (
              <li key={sentence.id} className="border-t border-line py-3">
                <p className="text-sm leading-7 text-foreground/90">{sentence.text}</p>
                <button
                  type="button"
                  onClick={() => toggle(sentence.id)}
                  className="mt-1 text-sm text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
                >
                  {saved ? "从笔记本拿下" : "记入笔记本"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {message ? <p className="mt-2 text-sm text-status-warn">{message}</p> : null}
    </div>
  );

  return (
    <aside className="mt-8 lg:mt-0 lg:w-64 lg:shrink-0">
      <button
        type="button"
        className="text-sm text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar lg:hidden"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        便携笔记本
      </button>
      <div className={open ? "mt-3 lg:mt-0" : "mt-3 hidden lg:block"}>{body}</div>
    </aside>
  );
}
