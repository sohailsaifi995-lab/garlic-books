import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { packingPerKg } from "./calc";

export type GoogleDrive = {
  email: string;
  refreshToken: string;
  folderId: string;
  connectedAt: string;
  lastBackupAt: string;
  lastBackupDate: string;
  lastBackupStatus: string; // "ok" or an error message
  lastBackupFile: string;
};

export type AppSettings = {
  businessName: string;
  businessPhone: string;
  city: string;
  upiId: string;
  packetSizeKg: number;
  pouchCost: number;
  stickerCost: number;
  labourPerKg: number;
  usualPrice: number;
  mandiTaxPct: number;
  transportPerKg: number;
  lossPct: number; // skin and bad cloves only
  peelRatioPct: number; // peeled kg ÷ kg given
  b2bTypes: string[];
  coverDays: number;
  deliveryCostPerOrder: number;
  targetMarginPct: number;
  lowStockKg: number;
  dailyKg: number;
  showGraphs: boolean;
  customerTypes: string[];
  reminderDays: number;
  creditLimit: number;
  billNote: string;
  sessionSecret: string;
  google: GoogleDrive | null;
};

export const DEFAULT_SETTINGS: AppSettings = {
  businessName: "Garlic Books",
  businessPhone: "",
  city: "",
  upiId: "",
  packetSizeKg: 1,
  pouchCost: 1.8,
  stickerCost: 4,
  labourPerKg: 6,
  usualPrice: 230,
  mandiTaxPct: 8,
  transportPerKg: 4,
  lossPct: 15,
  peelRatioPct: 70,
  b2bTypes: ["Hotel", "Distributor"],
  deliveryCostPerOrder: 40,
  coverDays: 7,
  targetMarginPct: 25,
  lowStockKg: 20,
  dailyKg: 15,
  showGraphs: true,
  customerTypes: ["Hotel", "Home", "Distributor"],
  reminderDays: 7,
  creditLimit: 5000,
  billNote: "Keep peeled garlic in the fridge and use within 7 days.",
  sessionSecret: "",
  google: null,
};

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.select().from(settings).where(eq(settings.id, 1));
  const data = (rows[0]?.data ?? {}) as Partial<AppSettings>;
  return { ...DEFAULT_SETTINGS, ...data };
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const db = await getDb();
  const current = await getSettings();
  const next = { ...current, ...patch };
  await db
    .insert(settings)
    .values({ id: 1, data: next as Record<string, unknown> })
    .onConflictDoUpdate({ target: settings.id, set: { data: next as Record<string, unknown>, updatedAt: new Date() } });
  return next;
}

/** Settings that are safe to send to the browser (no secrets). */
export function publicSettings(s: AppSettings) {
  const { sessionSecret: _s, google, ...rest } = s;
  void _s;
  return {
    ...rest,
    google: google
      ? {
          email: google.email,
          connectedAt: google.connectedAt,
          lastBackupAt: google.lastBackupAt,
          lastBackupStatus: google.lastBackupStatus,
          lastBackupFile: google.lastBackupFile,
        }
      : null,
  };
}

export function packingCost(s: AppSettings): number {
  return packingPerKg(s.packetSizeKg, s.pouchCost, s.stickerCost);
}
