const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inr2Fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

export const inr = (n: number) => inrFmt.format(Math.round(n) === 0 ? 0 : n);
export const inr2 = (n: number) => inr2Fmt.format(n);
export const kg = (n: number) => `${numFmt.format(n)} kg`;
export const num = (n: number) => numFmt.format(n);
export const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
export const signed = (n: number) => (n > 0 ? '+' : '') + inr(n);

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dateLabel(d: string, withYear = false) {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${months[m - 1]}${withYear ? ' ' + y : ''}`;
}
export const TYPE_LABEL: Record<string, string> = { retail: 'Home customer', business: 'Shop / Restaurant', distributor: 'Distributor' };
