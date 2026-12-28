import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { LOGIN_REQUIRED } from "@/lib/access";

// Quick check: send people without a login cookie to the login page.
// The real check happens on the server for every page and action.
export function proxy(request: NextRequest) {
  if (!LOGIN_REQUIRED) return NextResponse.next();
  const hasSession = request.cookies.has("gb_session");
  if (!hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/cron|api/health|_next|favicon.ico|icon|apple-icon|manifest).*)"],
};
