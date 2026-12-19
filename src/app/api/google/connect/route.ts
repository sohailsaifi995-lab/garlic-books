import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { authUrl, driveConfigured } from "@/lib/google";

export async function GET(request: Request) {
  const user = await getUser();
  const url = new URL(request.url);
  if (!user || user.role !== "owner") return NextResponse.redirect(new URL("/login", url));
  if (!driveConfigured()) return NextResponse.redirect(new URL("/settings?drive=notsetup#drive", url));
  const email = (url.searchParams.get("email") || "").trim();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const state = Buffer.from(bytes).toString("base64url");
  const res = NextResponse.redirect(authUrl(url.origin, email, state));
  res.cookies.set("gb_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
