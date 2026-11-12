import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, userForSession } from "@/lib/account";

/**
 * 渲染前的登录门。没有会话就去 /login，响应里不带书桌页。
 * /invite 保持可打开。/api 不进这个文件（matcher 排除），这次不加接口检查。
 * 会话仍由 account.ts 用本机文件核对。
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const user = userForSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (pathname === "/login") {
    if (user) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }
  if (pathname === "/invite" || pathname.startsWith("/invite/")) return NextResponse.next();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|.*\\.(?:png|svg|ico)$).*)"],
};
