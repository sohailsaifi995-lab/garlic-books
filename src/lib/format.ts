/** ₹12,772 (Indian grouping). Negative shows as −₹50. */
export function inr(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return "—";
  const s = Math.abs(n).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return (n < 0 ? "−₹" : "₹") + s;
}

/** +₹761 / −₹50 */
export function signedInr(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return "—";
  return (n >= 0 ? "+" : "") + inr(n, decimals);
}

export function kg(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const r = Math.round(n * 10) / 10;
  return `${r.toLocaleString("en-IN")} kg`;
}

export function pct(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return "—";
  return `${n.toFixed(decimals)}%`;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Keep only digits; drop a leading 91 / 0 for Indian mobile numbers. */
export function cleanPhone(p: string): string {
  let d = (p || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
}

export function prettyPhone(p: string): string {
  const d = cleanPhone(p);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
}

/** WhatsApp link that opens a chat with the message typed in. */
export function waLink(phone: string, text: string): string {
  const d = cleanPhone(phone);
  const num = d.length === 10 ? "91" + d : d;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp share without a fixed number (you pick the chat). */
export function waShare(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function num(v: FormDataEntryValue | null | undefined, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  const n = parseFloat(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
}

export function str(v: FormDataEntryValue | null | undefined): string {
  return v === null || v === undefined ? "" : String(v).trim();
}
