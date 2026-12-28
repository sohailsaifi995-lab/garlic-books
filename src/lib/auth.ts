import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { LOGIN_REQUIRED } from "./access";
import { getSettings, saveSettings } from "./settings";

export const SESSION_COOKIE = "gb_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type SessionUser = { id: number; name: string; role: "owner" | "staff" };

async function secretKey(): Promise<Uint8Array> {
  let secret = process.env.SESSION_SECRET;
  if (!secret) {
    // No env var set: create one and keep it in the database.
    const s = await getSettings();
    secret = s.sessionSecret;
    if (!secret) {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      secret = Buffer.from(bytes).toString("base64url");
      await saveSettings({ sessionSecret: secret });
    }
  }
  return new TextEncoder().encode(secret);
}

export async function createSession(user: SessionUser) {
  const token = await new SignJWT({ name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(await secretKey());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getUser(): Promise<SessionUser | null> {
  if (!LOGIN_REQUIRED) return { id: 0, name: "Owner", role: "owner" };
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await secretKey());
    const id = Number(payload.sub);
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, id));
    const u = rows[0];
    if (!u) return null;
    return { id: u.id, name: u.name, role: u.role === "owner" ? "owner" : "staff" };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export async function requireOwner(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "owner") redirect("/deliveries");
  return u;
}
