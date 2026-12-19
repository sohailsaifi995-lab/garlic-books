import { NextResponse } from "next/server";
import { runDriveBackup } from "@/lib/google";

export const maxDuration = 60;

// Called by Vercel every night (see vercel.json).
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  const fromVercelCron = (request.headers.get("user-agent") || "").startsWith("vercel-cron");
  const allowed = secret ? auth === `Bearer ${secret}` : fromVercelCron;
  if (!allowed) return NextResponse.json({ ok: false, message: "Not allowed" }, { status: 401 });
  const result = await runDriveBackup(false);
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
