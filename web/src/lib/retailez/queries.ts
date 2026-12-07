import "server-only";
import { db } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/recon/queries";

// RetailEZ (Amazon Vendor Central, 1P) recon: reconciled by invoice and payment, not by order item.
// Tables from supabase/migrations/20261207000000_retailez_recon.sql, loaded by ingest/retailez.

export type RezRun = { id: number; order_period_from: string | null; order_period_to: string | null; run_at: string; notes: string | null };

export type Payment = { payment_no: string; payment_date: string | null; amount: number; payment_type: string | null; payment_status: string | null };
export type Line = {
  id: number; payment_no: string; payment_date: string | null; invoice_no: string | null; invoice_date: string | null;
  txn_description: string | null; reference: string | null; category: string; state: string | null; po: string | null;
  invoice_amount: number | null; amount_paid: number; days_to_pay: number | null;
};
export type Invoice = {
  invoice_no: string; move_type: string | null; stream: string; state: string | null; odoo_ref: string | null;
  invoice_date: string | null; due_date: string | null; total: number; paid_vc: number; last_payment_date: string | null;
  open_amount: number; days_overdue: number | null; recon_status: string; odoo_payment_state: string | null;
};
export type Po = {
  account: string; po: string; order_date: string | null; status: string | null; ship_to: string | null;
  requested_units: number; accepted_units: number; received_units: number; cancelled_units: number;
  requested_cost: number; accepted_cost: number; received_cost: number;
};
export type ReturnRow = { return_date: string | null; quantity: number; total_cost: number; warehouse: string | null; vendor_code: string | null };
export type DfOrder = { dispatch_date: string | null; state: string | null; total_price: number };
export type Task = {
  task_id: string; title: string; owner_name: string | null; priority: string | null; due_date: string | null;
  description: string | null; what_to_check: string | null; where_to_check: string | null; what_to_fill: string | null;
  items: number; value: number; status: string; sort_order: number;
};
export type TaskItem = {
  id: number; task_id: string; item_ref: string | null; item_type: string | null; item_date: string | null; amount: number | null;
  details: Record<string, unknown>; status: string; owner_name: string | null; finding: string | null; evidence_ref: string | null;
};

/** RetailEZ runs, newest first. */
export async function getRezRuns(): Promise<RezRun[]> {
  const { data, error } = await db().from("recon_runs").select("*").eq("channel", "retailez").order("run_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as RezRun[];
}

export async function pickRezRun(param?: string | string[]) {
  const runs = await getRezRuns();
  const p = typeof param === "string" ? param : undefined;
  return { runs, run: runs.find((r) => String(r.id) === p) ?? runs[0] ?? null };
}

const n = (v: unknown) => Number(v ?? 0);
function all<T>(table: string, cols: string, runId: number, order: string) {
  return fetchAll<T>((from, to, count) =>
    db().from(table).select(cols, count ? { count: "exact" } : undefined).eq("run_id", runId).order(order).range(from, to) as never,
  ).then((rows) => rows.map((r) => {
    const o = r as Record<string, unknown>;
    for (const k of ["amount", "amount_paid", "invoice_amount", "total", "paid_vc", "open_amount", "requested_cost", "accepted_cost", "received_cost", "total_cost", "total_price", "value"]) {
      if (k in o && o[k] != null) o[k] = Number(o[k]);
    }
    return r;
  }));
}

export type RezData = {
  payments: Payment[]; lines: Line[]; invoices: Invoice[]; pos: Po[]; returns: ReturnRow[]; df: DfOrder[]; tasks: Task[];
};

// A run's rows never change after the load (task status lives in the Google Sheet for now), so cache per server instance.
const cache = new Map<number, { at: number; p: Promise<RezData> }>();
const TTL = 10 * 60_000;
export function getRezData(runId: number): Promise<RezData> {
  const hit = cache.get(runId);
  if (hit && Date.now() - hit.at < TTL) return hit.p;
  const p = Promise.all([
    all<Payment>("rez_payments", "payment_no, payment_date, amount, payment_type, payment_status", runId, "payment_no"),
    all<Line>("rez_remittance_lines", "id, payment_no, payment_date, invoice_no, invoice_date, txn_description, reference, category, state, po, invoice_amount, amount_paid, days_to_pay", runId, "id"),
    all<Invoice>("rez_invoices", "invoice_no, move_type, stream, state, odoo_ref, invoice_date, due_date, total, paid_vc, last_payment_date, open_amount, days_overdue, recon_status, odoo_payment_state", runId, "invoice_no"),
    all<Po>("rez_pos", "account, po, order_date, status, ship_to, requested_units, accepted_units, received_units, cancelled_units, requested_cost, accepted_cost, received_cost", runId, "po"),
    all<ReturnRow>("rez_returns", "return_date, quantity, total_cost, warehouse, vendor_code", runId, "id"),
    all<DfOrder>("rez_df_orders", "dispatch_date, state, total_price", runId, "sale_order_item_code"),
    all<Task>("rez_tasks", "task_id, title, owner_name, priority, due_date, description, what_to_check, where_to_check, what_to_fill, items, value, status, sort_order", runId, "sort_order"),
  ]).then(([payments, lines, invoices, pos, returns, df, tasks]) => ({ payments, lines, invoices, pos, returns, df, tasks }));
  p.catch(() => cache.delete(runId));
  cache.set(runId, { at: Date.now(), p });
  return p;
}

export async function getTaskItems(runId: number, taskId: string) {
  const rows = await fetchAll<TaskItem>((from, to, count) =>
    db().from("rez_task_items").select("id, task_id, item_ref, item_type, item_date, amount, details, status, owner_name, finding, evidence_ref", count ? { count: "exact" } : undefined)
      .eq("run_id", runId).eq("task_id", taskId).order("id").range(from, to) as never);
  return rows.map((r) => ({ ...r, amount: r.amount == null ? null : Number(r.amount) }));
}

// ---------------------------------------------------------------- summary

/** Receivable states, in the order they are shown. Open = still to receive. */
export const STATUS_META: { id: string; label: string; help: string; color: string; open: boolean; tone: "success" | "warning" | "danger" | "information" | "neutral" }[] = [
  { id: "Paid", label: "Paid", help: "Paid in full on Vendor Central", color: "var(--ds-background-success-bold)", open: false, tone: "success" },
  { id: "Open - not due", label: "Not yet due", help: "Sent, inside the credit period", color: "var(--ds-background-information-bold)", open: true, tone: "information" },
  { id: "Open - overdue", label: "Overdue", help: "Past due, no payment on Vendor Central", color: "var(--ds-background-danger-bold)", open: true, tone: "danger" },
  { id: "Short paid", label: "Short paid", help: "Part paid, balance not explained", color: "var(--ds-background-warning-bold)", open: true, tone: "warning" },
  { id: "Before window", label: "July: verify payment", help: "Invoices before the payment window pulled; most likely paid in August", color: "var(--ds-chart-neutral)", open: true, tone: "neutral" },
];
export const statusId = (s: string) => (s.startsWith("Before window") ? "Before window" : s);

export const DEDUCTIONS = ["Discount share (allowance notes)", "Returns", "Shortage", "Shortage reversal", "TDS"] as const;
export const DEDUCTION_LABEL: Record<string, string> = {
  "Discount share (allowance notes)": "Discount share (CCOGS)",
  Returns: "Returns",
  Shortage: "Quantity shortage",
  "Shortage reversal": "Shortage reversed",
  TDS: "TDS",
};

const month = (d: string | null) => (d ? d.slice(0, 7) : "");
export const inRange = (d: string | null, from?: string | null, to?: string | null) => !!d && (!from || d >= from) && (!to || d <= to.slice(0, 10));

export type MonthRow = {
  month: string; dfDispatched: number; invoicedDf: number; invoicedPo: number; creditNotes: number;
  received: number; deductions: number; returnsCost: number; returnUnits: number; poRequested: number; poReceived: number;
};

export function summarizeRez(d: RezData, run: RezRun) {
  const from = run.order_period_from, to = run.order_period_to;
  const sales = d.invoices.filter((i) => i.stream !== "Credit note");
  const inPeriod = sales.filter((i) => inRange(i.invoice_date, from, to));
  const invoiced = inPeriod.reduce((s, i) => s + i.total, 0);
  const invoicedDf = inPeriod.filter((i) => i.stream === "DF").reduce((s, i) => s + i.total, 0);
  const received = d.payments.reduce((s, p) => s + p.amount, 0);

  const byCat = new Map<string, number>();
  for (const l of d.lines) byCat.set(l.category, (byCat.get(l.category) ?? 0) + l.amount_paid);
  const deductions = DEDUCTIONS.reduce((s, c) => s + (byCat.get(c) ?? 0), 0); // negative

  const status = STATUS_META.map((m) => {
    const rows = sales.filter((i) => statusId(i.recon_status) === m.id);
    return { ...m, count: rows.length, value: rows.reduce((s, i) => s + (m.open ? i.open_amount : i.total), 0) };
  });
  const open = (ids: string[]) => status.filter((s) => ids.includes(s.id)).reduce((a, s) => a + s.value, 0);
  const openReceivable = open(["Open - not due", "Open - overdue", "Short paid"]);
  const overdue = open(["Open - overdue", "Short paid"]);

  const buckets = ["Not due", "1–30 days", "31–60 days", "61–90 days", "90+ days"];
  const bucketOf = (dd: number | null) => (dd == null || dd <= 0 ? 0 : dd <= 30 ? 1 : dd <= 60 ? 2 : dd <= 90 ? 3 : 4);
  const ageing = ["DF", "PO"].map((stream) => {
    const v = buckets.map(() => 0);
    for (const i of sales) if (i.stream === stream && ["Open - not due", "Open - overdue", "Short paid"].includes(i.recon_status)) v[bucketOf(i.days_overdue)]! += i.open_amount;
    return { stream, v, total: v.reduce((a, b) => a + b, 0) };
  });

  const months = new Map<string, MonthRow>();
  const m = (k: string) => {
    if (!k || (from && k < from.slice(0, 7)) || (to && k > to.slice(0, 7))) return null;
    if (!months.has(k)) months.set(k, { month: k, dfDispatched: 0, invoicedDf: 0, invoicedPo: 0, creditNotes: 0, received: 0, deductions: 0, returnsCost: 0, returnUnits: 0, poRequested: 0, poReceived: 0 });
    return months.get(k)!;
  };
  for (const o of d.df) { const r = m(month(o.dispatch_date)); if (r) r.dfDispatched += o.total_price; }
  for (const i of d.invoices) {
    const r = m(month(i.invoice_date)); if (!r) continue;
    if (i.stream === "DF") r.invoicedDf += i.total; else if (i.stream === "PO") r.invoicedPo += i.total; else r.creditNotes += i.total;
  }
  for (const p of d.payments) { const r = m(month(p.payment_date)); if (r) r.received += p.amount; }
  for (const l of d.lines) if ((DEDUCTIONS as readonly string[]).includes(l.category)) { const r = m(month(l.payment_date)); if (r) r.deductions += l.amount_paid; }
  for (const x of d.returns) { const r = m(month(x.return_date)); if (r) { r.returnsCost += x.total_cost; r.returnUnits += x.quantity; } }
  for (const p of d.pos) { const r = m(month(p.order_date)); if (r) { r.poRequested += p.requested_cost; r.poReceived += p.received_cost; } }

  const openTasks = d.tasks.filter((t) => !["No action needed", "Done - as expected", "Done - issue found"].includes(t.status));
  const sinceSep = d.pos.filter((p) => inRange(p.order_date, from, null));
  return {
    invoiced, invoicedDf, invoicedPo: invoiced - invoicedDf, invoiceCount: inPeriod.length,
    creditNotes: d.invoices.filter((i) => i.stream === "Credit note").reduce((s, i) => s + i.total, 0),
    received, paymentCount: d.payments.length, deductions, byCat,
    status, openReceivable, overdue, ageing, buckets,
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    tasks: d.tasks, openTasks,
    po: {
      count: sinceSep.length, requested: sinceSep.reduce((s, p) => s + p.requested_cost, 0), received: sinceSep.reduce((s, p) => s + p.received_cost, 0),
      unconfirmed: sinceSep.filter((p) => p.status === "Unconfirmed"),
    },
    returns: { units: d.returns.reduce((s, r) => s + r.quantity, 0), cost: d.returns.reduce((s, r) => s + r.total_cost, 0) },
    dfDispatched: d.df.reduce((s, o) => s + o.total_price, 0),
  };
}
export type RezSummary = ReturnType<typeof summarizeRez>;

/** Totals the "Total business" view needs, by invoice month. Received and still to receive are for the invoices of that month. */
export function rezByMonth(d: RezData, run: RezRun) {
  const out = new Map<string, { sales: number; received: number; toReceive: number; overdue: number }>();
  for (const i of d.invoices) {
    if (i.stream === "Credit note" || !inRange(i.invoice_date, run.order_period_from, run.order_period_to)) continue;
    const k = month(i.invoice_date);
    const r = out.get(k) ?? { sales: 0, received: 0, toReceive: 0, overdue: 0 };
    r.sales += i.total;
    r.received += i.paid_vc;
    if (["Open - not due", "Open - overdue", "Short paid"].includes(i.recon_status)) r.toReceive += i.open_amount;
    if (["Open - overdue", "Short paid"].includes(i.recon_status)) r.overdue += i.open_amount;
    out.set(k, r);
  }
  return out;
}

export { n as toNum };
