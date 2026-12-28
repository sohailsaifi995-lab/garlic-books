"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { LOGIN_REQUIRED } from "@/lib/access";
import { createSession } from "@/lib/auth";
import { cleanPhone, str } from "@/lib/format";
import { saveSettings } from "@/lib/settings";
import type { ActionState } from "@/components/action-form";

function normLogin(v: string) {
  const s = v.trim().toLowerCase();
  if (s.includes("@")) return s;
  return cleanPhone(s);
}

export async function setupOwner(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!LOGIN_REQUIRED) redirect("/");
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(users);
  if (Number(n) > 0) return { ok: false, message: "An owner already exists. Please log in." };
  const name = str(fd.get("name"));
  const business = str(fd.get("business"));
  const login = normLogin(str(fd.get("login")));
  const password = str(fd.get("password"));
  if (!name || !login) return { ok: false, message: "Please fill your name and phone number or email." };
  if (password.length < 6) return { ok: false, message: "Password needs at least 6 characters." };
  const hash = await bcrypt.hash(password, 10);
  const [u] = await db.insert(users).values({ name, login, passwordHash: hash, role: "owner" }).returning();
  if (business) await saveSettings({ businessName: business });
  await createSession({ id: u.id, name: u.name, role: "owner" });
  redirect("/settings?welcome=1");
}

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!LOGIN_REQUIRED) redirect("/");
  const db = await getDb();
  const loginId = normLogin(str(fd.get("login")));
  const password = str(fd.get("password"));
  const [u] = await db.select().from(users).where(eq(users.login, loginId));
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) {
    return { ok: false, message: "Wrong phone/email or password." };
  }
  await createSession({ id: u.id, name: u.name, role: u.role === "owner" ? "owner" : "staff" });
  redirect(u.role === "owner" ? "/" : "/deliveries");
}
