// Dates in IST, day first with 3-letter months: "1 Sep 2026", "1 Sep 2026, 6:08 PM".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function ist(v: string) {
  // Date-only values ("2026-09-01") are calendar dates, not instants.
  const t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00Z") : new Date(new Date(v).getTime() + 5.5 * 3600_000);
  return { y: t.getUTCFullYear(), m: MONTHS[t.getUTCMonth()]!, d: t.getUTCDate(), h: t.getUTCHours(), min: t.getUTCMinutes() };
}

export function fmtDateTime(v?: string | null) {
  if (!v) return "—";
  const p = ist(v);
  const h12 = p.h % 12 || 12;
  return `${p.d} ${p.m} ${p.y}, ${h12}:${String(p.min).padStart(2, "0")} ${p.h < 12 ? "AM" : "PM"}`;
}
export function fmtDate(v?: string | null) {
  if (!v) return "—";
  const p = ist(v);
  return `${p.d} ${p.m} ${p.y}`;
}
export const fmtNum = (v?: number | null) => (v == null ? "—" : Math.round(v).toLocaleString("en-IN"));
export const fmtPct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;

/** Full rupees: ₹7,49,76,560 */
export const fmtMoney = (v?: number | null) => (v == null ? "—" : `₹${Math.round(Number(v)).toLocaleString("en-IN")}`);

/** Compact rupees in Indian units: ₹7.50 Cr, ₹12.4 L, ₹8,420 */
export function fmtMoneyShort(v?: number | null) {
  if (v == null) return "—";
  const n = Number(v);
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)} L`;
  return `${sign}₹${Math.round(a).toLocaleString("en-IN")}`;
}

/** "1 Sep – 31 Oct 2026" */
export function fmtPeriod(from?: string | null, to?: string | null) {
  if (!from || !to) return "—";
  const a = ist(from);
  return `${a.d} ${a.m}${from.slice(0, 4) === to.slice(0, 4) ? "" : ` ${a.y}`} – ${fmtDate(to)}`;
}

/** "2026-09" → "Sep 2026" */
export function fmtMonth(m: string) {
  const [y, mm] = m.split("-");
  return `${MONTHS[Number(mm) - 1] ?? mm} ${y}`;
}

/** "Sep 2026", "Sep – Oct 2026", "Dec 2026 – Jan 2027" */
export function fmtMonthRange(from: string, to: string) {
  if (from === to) return fmtMonth(from);
  const [a] = fmtMonth(from).split(" ");
  return from.slice(0, 4) === to.slice(0, 4) ? `${a} – ${fmtMonth(to)}` : `${fmtMonth(from)} – ${fmtMonth(to)}`;
}
