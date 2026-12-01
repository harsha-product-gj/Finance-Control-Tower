// Building blocks for the recon screens (Intellsys KpiTile, segmented bar, run picker).
import type { ReactNode } from "react";
import Link from "next/link";
import { fmtDateTime, fmtMonth, fmtMonthRange, fmtNum, fmtPct, fmtPeriod } from "@/lib/format";
import type { Period, Run, Scope } from "@/lib/recon/queries";

/** Intellsys KpiTile: label, 28px value, optional note. */
export function KpiTile({ label, value, note, href }: { label: string; value: ReactNode; note?: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-xs leading-4 text-ds-text-subtle">{label}</p>
      <p className="mt-3 text-[28px] leading-8 text-ds-text tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs leading-4 text-ds-text-subtlest">{note}</p>}
    </>
  );
  const cls = "block min-w-[180px] flex-1 rounded-ds-large border border-ds-border bg-ds-surface p-3";
  return href ? <Link href={href} className={`${cls} ds-focus hover:bg-ds-surface-hovered`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">{children}</div>;
}

export type Segment = { id: string; label: string; help?: string; value: number; color: string; note?: string };

/**
 * One 100% bar split into named parts, with a legend that carries the numbers
 * (identity never by colour alone). Segments keep a 2px surface gap.
 */
export function SegmentBar({ segments, unit = "items" }: { segments: Segment[]; unit?: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const shown = segments.filter((s) => s.value > 0);
  return (
    <div>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-ds-small" role="img"
        aria-label={shown.map((s) => `${s.label} ${fmtPct(s.value / total)}`).join(", ")}>
        {shown.map((s) => (
          <div key={s.id} title={`${s.label}: ${fmtNum(s.value)} ${unit} (${fmtPct(s.value / total)})`}
            className="h-full first:rounded-l-ds-small last:rounded-r-ds-small"
            style={{ width: `${(s.value / total) * 100}%`, minWidth: 3, background: s.color }} />
        ))}
      </div>
      <ul className="mt-3 divide-y divide-ds-border">
        {segments.map((s) => (
          <li key={s.id} className="grid grid-cols-[12px_1fr_auto] items-baseline gap-x-2 py-2">
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0">
              <span className="font-medium">{s.label}</span>
              {s.help && <span className="block text-xs text-ds-text-subtlest">{s.help}</span>}
            </span>
            <span className="text-right tabular-nums">
              {fmtNum(s.value)} <span className="inline-block w-14 text-ds-text-subtle">{fmtPct(s.value / total)}</span>
              {s.note && <span className="block text-xs text-ds-text-subtlest">{s.note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Thin progress meter (validated share, reconciled share). */
export function Meter({ value, color = "var(--ds-background-success-bold)", label }: { value: number; color?: string; label: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <div className="h-1.5 w-full rounded-full bg-ds-background-neutral" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={label}>
      <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: color, minWidth: pct > 0 ? 4 : 0 }} />
    </div>
  );
}

/**
 * Run and month picker: a GET form so the choice stays in the URL and on every link.
 * From and To pick one month (same month) or a range; the full range means all months.
 */
export function ScopePicker({ scope, extra = {}, showRun = true }: { scope: Scope; extra?: Record<string, string>; showRun?: boolean }) {
  const { runs, run, months, period } = scope;
  const from = period?.from ?? months[0];
  const to = period?.to ?? months[months.length - 1];
  const sel = "ds-input h-8 w-auto pr-8";
  return (
    <form method="get" className="flex flex-wrap items-center gap-2">
      {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {showRun && runs.length > 1 ? (
        <>
          <label htmlFor="run" className="text-ds-text-subtle">Run</label>
          <select id="run" name="run" defaultValue={run.id} className={sel}>
            {runs.map((r, i) => (
              <option key={r.id} value={r.id}>
                {fmtPeriod(r.order_period_from, r.order_period_to)} · {fmtDateTime(r.run_at)}{i === 0 ? " (latest)" : ""}
              </option>
            ))}
          </select>
        </>
      ) : scope.params.run ? <input type="hidden" name="run" value={scope.params.run} /> : null}
      {months.length > 1 && (
        <>
          <label htmlFor="from" className="text-ds-text-subtle">Orders from</label>
          <select id="from" name="from" defaultValue={from} className={sel}>
            {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
          </select>
          <label htmlFor="to" className="text-ds-text-subtle">to</label>
          <select id="to" name="to" defaultValue={to} className={sel}>
            {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
          </select>
        </>
      )}
      <button className="ds-focus h-8 rounded-ds-medium bg-ds-background-neutral px-3 font-medium text-ds-text-subtle hover:bg-ds-background-neutral-hovered">Show</button>
      {period && (
        <a href={`?${new URLSearchParams({ ...extra, ...(scope.params.run ? { run: scope.params.run } : {}) })}`}
          className="ds-focus h-8 rounded-ds-medium px-2 leading-8 text-ds-link hover:underline">All months</a>
      )}
    </form>
  );
}

/** What the page covers: the run, and the months picked if not all. */
export function RunLine({ run, period }: { run: Run; period?: Period }) {
  return (
    <>
      Flipkart orders {period ? <b className="font-semibold text-ds-text">{fmtMonthRange(period.from, period.to)}</b> : fmtPeriod(run.order_period_from, run.order_period_to)}
      {period && <> (of {fmtPeriod(run.order_period_from, run.order_period_to)})</>} · run {run.id}, {fmtDateTime(run.run_at)}
    </>
  );
}

/** Shown when a month filter hides gap items on orders older than the run. */
export function EarlierOrdersNote({ count }: { count: number }) {
  if (!count) return null;
  return (
    <p className="mb-4 rounded-ds-medium bg-ds-background-neutral px-3 py-2 text-ds-text-subtle">
      {fmtNum(count)} gap items are returns on orders placed before this run&apos;s period. They count only when all months are shown.
    </p>
  );
}
