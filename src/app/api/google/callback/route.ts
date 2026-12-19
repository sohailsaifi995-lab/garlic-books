import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { connectWithCode, runDriveBackup } from "@/lib/google";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const back = (q: string) => {
    const res = NextResponse.redirect(new URL(`/settings?${q}#drive`, url));
    res.cookies.delete("gb_oauth_state");
    return res;
  };
  const user = await getUser();
  if (!user || user.role !== "owner") return NextResponse.redirect(new URL("/login", url));
  if (url.searchParams.get("error")) return back("drive=cancelled");
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!code || !state || state !== request.cookies.get("gb_oauth_state")?.value) return back("drive=failed");
  try {
    await connectWithCode(code, url.origin);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    return back(`drive=failed&why=${encodeURIComponent(msg)}`);
  }
  // First backup right away, so you can see it in Drive.
  const r = await runDriveBackup(true);
  return back(r.ok ? "drive=connected" : `drive=connected&why=${encodeURIComponent(r.message)}`);
}
