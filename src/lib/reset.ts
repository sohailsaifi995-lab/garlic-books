import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, closings, customers, expenses, mandiRates, orders, payments, peelBatches, purchases, stockAdjustments, workers } from "@/db/schema";

/** Deletes everything except logins and settings. One statement, so it empties all of them or none. */
export async function deleteAllEntries() {
  const db = await getDb();
  await db.execute(
    sql`truncate table ${orders}, ${payments}, ${customers}, ${purchases}, ${peelBatches}, ${workers}, ${stockAdjustments}, ${closings}, ${cashEntries}, ${expenses}, ${mandiRates} restart identity`,
  );
}
