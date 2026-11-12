/**
 * 这一次渲染里的当前账号。会话仍由 account.ts 核对。
 * 没有 "use client"。
 */

import { cache } from "react";
import { cookies } from "next/headers";
import { SESSION_COOKIE, userForSession, type PublicUser } from "./account.ts";

export const currentUser = cache(async (): Promise<PublicUser | null> => {
  return userForSession((await cookies()).get(SESSION_COOKIE)?.value);
});
