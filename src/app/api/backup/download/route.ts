import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { buildBackup } from "@/lib/backup";

export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await getUser();
  if (!user || user.role !== "owner") return NextResponse.redirect(new URL("/login", request.url));
  const { buffer, fileName } = await buildBackup();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
