// All dates are plain 'YYYY-MM-DD' strings in India time (Asia/Kolkata).

const TZ = "Asia/Kolkata";

export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

function toUTC(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fromUTC(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  const dt = toUTC(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUTC(dt);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000);
}

/** Monday of the week containing d. */
export function startOfWeek(d: string): string {
  const dow = toUTC(d).getUTCDay(); // 0 Sun
  return addDays(d, dow === 0 ? -6 : 1 - dow);
}

export function startOfMonth(d: string): string {
  return d.slice(0, 8) + "01";
}

export function endOfMonth(d: string): string {
  const dt = toUTC(startOfMonth(d));
  dt.setUTCMonth(dt.getUTCMonth() + 1);
  dt.setUTCDate(0);
  return fromUTC(dt);
}

export function addMonths(d: string, n: number): string {
  const dt = toUTC(startOfMonth(d));
  dt.setUTCMonth(dt.getUTCMonth() + n);
  return fromUTC(dt);
}

export function daysInMonth(d: string): number {
  return Number(endOfMonth(d).slice(8, 10));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "19 Dec" */
export function shortDate(d: string): string {
  if (!d) return "";
  return `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
}

/** "19 Dec 2026" */
export function fullDate(d: string): string {
  return `${shortDate(d)} ${d.slice(0, 4)}`;
}

/** "December 2026" */
export function monthLabel(d: string): string {
  return `${LONG_MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}

/** "Saturday, 19 December" */
export function longDay(d: string): string {
  return `${DAYS[toUTC(d).getUTCDay()]}, ${Number(d.slice(8, 10))} ${LONG_MONTHS[Number(d.slice(5, 7)) - 1]}`;
}

export function isDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function agoText(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}
