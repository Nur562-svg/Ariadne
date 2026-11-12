"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Item = { id: string; label: string };

export default function LessonControls({
  loggedIn,
  styles,
  models,
  styleId,
  modelId,
}: {
  loggedIn: boolean;
  styles: Item[];
  models: Item[];
  styleId: string;
  modelId: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function choose(patch: { style?: string; modelId?: string | null }) {
    const res = await fetch("/api/account/preference", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const body = (await res.json()) as { ok?: boolean; message?: string };
    setMessage(body.ok ? "" : body.message ?? "没有记下选择。");
    if (body.ok) router.refresh();
  }

  if (!loggedIn) {
    return <p className="mt-4 text-sm leading-7 text-muted">登录后才能选择讲解风格和模型。已写好的讲义不会因此改写。</p>;
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-3 text-sm" aria-label="讲解风格">
        {styles.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => choose({ style: item.id })}
            className={
              item.id === styleId
                ? "rounded-full border border-cinnabar px-3 py-1 text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
                : "rounded-full border border-line px-3 py-1 text-muted focus-visible:outline-2 focus-visible:outline-cinnabar"
            }
            aria-pressed={item.id === styleId}
          >
            {item.label}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm text-muted" htmlFor="lesson-model">
        模型
      </label>
      <select
        id="lesson-model"
        className="mt-1 border border-line bg-card px-2 py-1 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-cinnabar"
        value={modelId ?? ""}
        onChange={(event) => choose({ modelId: event.target.value || null })}
      >
        <option value="">未选择</option>
        {models.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      {models.length === 0 ? <p className="mt-2 text-sm leading-7 text-foreground/85">现在没有可用的模型。</p> : null}
      {message ? <p className="mt-2 text-sm leading-7 text-status-warn">{message}</p> : null}
    </div>
  );
}
