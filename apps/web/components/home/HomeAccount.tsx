"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const fieldClass =
  "mt-2 w-full border border-line bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-cinnabar";

export default function HomeAccount({ loggedIn }: { loggedIn: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function createTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const res = await fetch("/api/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: data.get("title"), material: data.get("material") }),
    });
    const body = (await res.json()) as { ok?: boolean; message?: string };
    setMessage(body.ok ? "" : body.message ?? "课题没有写成。");
    if (body.ok) {
      event.currentTarget.reset();
      router.refresh();
    }
  }

  if (!loggedIn) return null;

  return (
    <div className="mt-4">
      <form onSubmit={createTopic} className="mt-6 max-w-sm">
        <label className="block text-sm text-muted" htmlFor="topic-title">
          课题标题
        </label>
        <input id="topic-title" name="title" required className={fieldClass} />
        <label className="mt-3 block text-sm text-muted" htmlFor="topic-material">
          短材料
        </label>
        <textarea id="topic-material" name="material" required rows={6} className={fieldClass} />
        <button type="submit" className="mt-4 text-sm text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar">
          建立课题
        </button>
        {message ? <p className="mt-3 text-sm leading-7 text-status-warn">{message}</p> : null}
      </form>
    </div>
  );
}
