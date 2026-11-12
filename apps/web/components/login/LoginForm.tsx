"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const fieldClass =
  "mt-2 w-full border border-line bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-cinnabar";

const KNOWN = new Set(["账号或密码不对。", "这个名字已经有了。", "名字用 2 到 32 个字，密码至少 8 位。"]);

function failureText(message: string | undefined): string {
  return message && KNOWN.has(message) ? message : "没有完成。";
}

export default function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    let res: Response;
    try {
      res = await fetch(mode === "login" ? "/api/account/login" : "/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, password }),
      });
    } catch {
      setPassword("");
      setMessage("没有完成。");
      return;
    }
    let body: { ok?: boolean; message?: string };
    try {
      body = (await res.json()) as { ok?: boolean; message?: string };
    } catch {
      setPassword("");
      setMessage("没有完成。");
      return;
    }
    if (!res.ok || !body.ok) {
      setPassword("");
      setMessage(failureText(body.message));
      return;
    }
    router.push("/");
  }

  function switchMode() {
    setMode(mode === "login" ? "register" : "login");
    setMessage("");
  }

  const title = mode === "login" ? "登录" : "注册";

  return (
    <form onSubmit={submit} className="mt-8 max-w-sm">
      <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">{title}</h1>
      <p className="mt-4 text-sm leading-7 text-foreground/85">
        {mode === "login" ? "用你的名字进入书桌。" : "名字用 2 到 32 个字，密码至少 8 位。"}
      </p>
      <label className="mt-4 block text-sm text-muted" htmlFor="login-name">
        名字
      </label>
      <input
        id="login-name"
        name="name"
        autoComplete="username"
        required
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={fieldClass}
      />
      <label className="mt-3 block text-sm text-muted" htmlFor="login-password">
        密码
      </label>
      <input
        id="login-password"
        name="password"
        type="password"
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className={fieldClass}
      />
      <button
        type="submit"
        className="mt-4 inline-block rounded-md bg-cinnabar px-5 py-2.5 text-sm text-white focus-visible:outline-2 focus-visible:outline-cinnabar focus-visible:outline-offset-2"
      >
        {title}
      </button>
      <button
        type="button"
        onClick={switchMode}
        className="mt-4 block text-sm text-muted focus-visible:outline-2 focus-visible:outline-cinnabar"
      >
        {mode === "login" ? "没有账号，去注册" : "已有账号，去登录"}
      </button>
      {message ? <p className="mt-3 text-sm leading-7 text-status-warn">{message}</p> : null}
    </form>
  );
}
