import "server-only";
import { buildBackup } from "./backup";
import { todayIST } from "./dates";
import { getSettings, saveSettings, type GoogleDrive } from "./settings";

const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/drive.file"];
const FOLDER_NAME = "Garlic Books Backups";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function driveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function redirectUri(origin: string): string {
  const base = (process.env.APP_URL || origin).replace(/\/$/, "");
  return `${base}/api/google/callback`;
}

export function authUrl(origin: string, email: string, state: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  if (email) p.set("login_hint", email);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
  });
  const json = (await res.json()) as Record<string, string>;
  if (!res.ok) throw new Error(json.error_description || json.error || `Google said ${res.status}`);
  return json;
}

function emailFromIdToken(idToken: string | undefined): string {
  if (!idToken) return "";
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return String(payload.email ?? "");
  } catch {
    return "";
  }
}

/** Finishes the "Connect Google Drive" step and saves the connection. */
export async function connectWithCode(code: string, origin: string): Promise<GoogleDrive> {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri(origin) });
  const current = (await getSettings()).google;
  const refreshToken = t.refresh_token || current?.refreshToken;
  if (!refreshToken) throw new Error("Google did not give long-term access. Please try connecting again.");
  const google: GoogleDrive = {
    email: emailFromIdToken(t.id_token) || current?.email || "",
    refreshToken,
    folderId: current?.folderId ?? "",
    connectedAt: new Date().toISOString(),
    lastBackupAt: current?.lastBackupAt ?? "",
    lastBackupDate: current?.lastBackupDate ?? "",
    lastBackupStatus: current?.lastBackupStatus ?? "",
    lastBackupFile: current?.lastBackupFile ?? "",
  };
  await saveSettings({ google });
  return google;
}

async function accessToken(refreshToken: string): Promise<string> {
  const t = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
  return t.access_token;
}

async function ensureFolder(token: string, folderId: string): Promise<string> {
  if (folderId) {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,trashed`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      const j = (await r.json()) as { trashed?: boolean };
      if (!j.trashed) return folderId;
    }
  }
  const r = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  const j = (await r.json()) as { id?: string; error?: { message?: string } };
  if (!r.ok || !j.id) throw new Error(j.error?.message || "Could not create the backup folder in Drive.");
  return j.id;
}

async function upload(token: string, folderId: string, name: string, data: Buffer): Promise<string> {
  const boundary = "gb" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: [folderId], mimeType: XLSX });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${XLSX}\r\n\r\n`),
    data,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  const j = (await r.json()) as { id?: string; error?: { message?: string } };
  if (!r.ok || !j.id) throw new Error(j.error?.message || `Upload failed (${r.status}).`);
  return j.id;
}

export type BackupResult = { ok: boolean; skipped?: boolean; message: string; file?: string };

/** Uploads today's Excel backup to the connected Drive. Skips if already done today unless forced. */
export async function runDriveBackup(force = false): Promise<BackupResult> {
  const s = await getSettings();
  const g = s.google;
  if (!driveConfigured()) return { ok: false, message: "Google sign-in is not set up on the server yet." };
  if (!g?.refreshToken) return { ok: false, message: "Google Drive is not connected." };
  const today = todayIST();
  if (!force && g.lastBackupDate === today && g.lastBackupStatus === "ok") {
    return { ok: true, skipped: true, message: "Already backed up today.", file: g.lastBackupFile };
  }
  try {
    const token = await accessToken(g.refreshToken);
    const folderId = await ensureFolder(token, g.folderId);
    const { buffer, fileName } = await buildBackup();
    await upload(token, folderId, fileName, buffer);
    await saveSettings({
      google: { ...g, folderId, lastBackupAt: new Date().toISOString(), lastBackupDate: today, lastBackupStatus: "ok", lastBackupFile: fileName },
    });
    return { ok: true, message: `Saved ${fileName} to your Drive.`, file: fileName };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const friendly = /invalid_grant/i.test(msg)
      ? "Google access expired or was removed. Please connect Google Drive again."
      : msg;
    await saveSettings({ google: { ...g, lastBackupAt: new Date().toISOString(), lastBackupStatus: friendly } });
    return { ok: false, message: friendly };
  }
}

export async function disconnectDrive() {
  const g = (await getSettings()).google;
  if (g?.refreshToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(g.refreshToken)}`, { method: "POST" });
    } catch {
      // ignore: we forget the token either way
    }
  }
  await saveSettings({ google: null });
}
