import "server-only";
import { db } from "@/lib/supabase/server";
import {
  GAP_ORDER, PAYOUT_GROUPS, payoutGroup, RECON_GROUPS, reconGroup, tagCode, VALIDATED,
  type PayoutGroup, type ReconGroup,
} from "./tags";

const PAGE = 1000; // PostgREST max rows per request

export type Run = {
  id: number;
  channel: string;
  order_period_from: string | null;
  order_period_to: string | null;
  run_at: string;
  notes: string | null;
  items: number;
};

export type ResultRow = {
  order_item_id: string;
  payout_tag: string | null;
  recon_tag: string | null;
  gap_tab: string | null;
  match_type: string | null;
  amount_settled: number | null;
  value_ref: number | null;
};

export type TaskRow = {
  id: number;
  gap_tab: string;
  order_item_id: string | null;
  return_id: string | null;
  team: string;
  status: string;
  first_seen_run_id: number | null;
  last_seen_run_id: number | null;
};

/** Fetch every row of a filtered select, pages in parallel after the first. */
async function fetchAll<T>(build: (from: number, to: number, count: boolean) => PromiseLike<{ data: T[] | null; count: number | null; error: { message: string } | null }>) {
  const first = await build(0, PAGE - 1, true);
  if (first.error) throw new Error(first.error.message);
  const total = first.count ?? first.data?.length ?? 0;
  const rest = [];
  for (let from = PAGE; from < total; from += PAGE) rest.push(build(from, from + PAGE - 1, false));
  const pages = await Promise.all(rest);
  const out = [...(first.data ?? [])];
  for (const p of pages) {
    if (p.error) throw new Error(p.error.message);
    out.push(...(p.data ?? []));
  }
  return out;
}

// Results of a run never change, so they are cached per server instance.
const resultCache = new Map<number, Promise<ResultRow[]>>();
const TASK_TTL = 5 * 60_000;
let taskCache: { at: number; rows: Promise<TaskRow[]> } | null = null;

export function getRunResults(runId: number) {
  let p = resultCache.get(runId);
  if (!p) {
    p = fetchAll<ResultRow>((from, to, count) =>
      db().from("recon_results")
        .select("order_item_id, payout_tag, recon_tag, gap_tab, match_type, amount_settled, value_ref", count ? { count: "exact" } : undefined)
        .eq("run_id", runId).order("order_item_id").range(from, to),
    );
    p.catch(() => resultCache.delete(runId));
    resultCache.set(runId, p);
  }
  return p;
}

/** All team tasks (gap items). Task status changes, so this is cached for 5 minutes only. */
export function getTasks() {
  if (!taskCache || Date.now() - taskCache.at > TASK_TTL) {
    const rows = fetchAll<TaskRow>((from, to, count) =>
      db().from("recon_tasks")
        .select("id, gap_tab, order_item_id, return_id, team, status, first_seen_run_id, last_seen_run_id", count ? { count: "exact" } : undefined)
        .order("id").range(from, to),
    );
    rows.catch(() => (taskCache = null));
    taskCache = { at: Date.now(), rows };
  }
  return taskCache.rows;
}

/** Recon runs that have results, newest first. Empty runs (failed loads) are left out. */
export async function getRuns(): Promise<Run[]> {
  const { data, error } = await db().from("recon_runs").select("*").order("run_at", { ascending: false });
  if (error) throw new Error(error.message);
  const runs = await Promise.all(
    (data ?? []).map(async (r) => {
      const { count } = await db().from("recon_results").select("run_id", { count: "exact", head: true }).eq("run_id", r.id);
      return { ...r, items: count ?? 0 } as Run;
    }),
  );
  return runs.filter((r) => r.items > 0);
}

/** The run asked for in ?run=, else the latest. */
export async function pickRun(param?: string) {
  const runs = await getRuns();
  const run = runs.find((r) => String(r.id) === param) ?? runs[0] ?? null;
  return { runs, run };
}

type Bucket = { items: number; value: number; settled: number };
const bucket = (): Bucket => ({ items: 0, value: 0, settled: 0 });
const add = (b: Bucket, r: ResultRow) => {
  b.items += 1;
  b.value += Number(r.value_ref ?? 0);
  b.settled += Number(r.amount_settled ?? 0);
};

export type GapSummary = { tab: string; tasks: number; items: number; value: number; validated: number; inProgress: number };

export type RunSummary = {
  total: Bucket;
  recon: Record<ReconGroup, Bucket>;
  payout: Record<PayoutGroup, Bucket>;
  reconTags: { tag: string; group: ReconGroup; b: Bucket }[];
  payoutTags: { tag: string; group: PayoutGroup; b: Bucket }[];
  gaps: GapSummary[];
  /** Share of in-scope items that are reconciled. */
  reconciledPct: number;
  /** Items in a gap: distinct order items with an open gap task in this run. */
  gapTasks: number;
  gapValue: number;
  highPriorityValue: number;
  validated: number;
};

/** Every number on the overview, built from one run's results and its gap tasks. */
export async function summarizeRun(runId: number): Promise<RunSummary> {
  const [rows, allTasks] = await Promise.all([getRunResults(runId), getTasks()]);
  const tasks = allTasks.filter((t) => (t.first_seen_run_id ?? 0) <= runId && (t.last_seen_run_id ?? runId) >= runId);
  const byItem = new Map(rows.map((r) => [r.order_item_id, r]));

  const total = bucket();
  const recon = Object.fromEntries(RECON_GROUPS.map((g) => [g.id, bucket()])) as Record<ReconGroup, Bucket>;
  const payout = Object.fromEntries(PAYOUT_GROUPS.map((g) => [g.id, bucket()])) as Record<PayoutGroup, Bucket>;
  const rTags = new Map<string, { tag: string; group: ReconGroup; b: Bucket }>();
  const pTags = new Map<string, { tag: string; group: PayoutGroup; b: Bucket }>();

  for (const r of rows) {
    add(total, r);
    const rg = reconGroup(r.recon_tag, r.gap_tab);
    const pg = payoutGroup(r.payout_tag);
    add(recon[rg], r);
    add(payout[pg], r);
    const rt = r.recon_tag ?? "—";
    if (!rTags.has(rt)) rTags.set(rt, { tag: rt, group: reconGroup(r.recon_tag), b: bucket() });
    add(rTags.get(rt)!.b, r);
    const pt = r.payout_tag ?? "—";
    if (!pTags.has(pt)) pTags.set(pt, { tag: pt, group: pg, b: bucket() });
    add(pTags.get(pt)!.b, r);
  }

  const gaps: GapSummary[] = GAP_ORDER.map((tab) => {
    const ts = tasks.filter((t) => t.gap_tab === tab);
    const items = new Set(ts.map((t) => t.order_item_id).filter(Boolean) as string[]);
    let value = 0;
    for (const i of items) value += Number(byItem.get(i)?.value_ref ?? 0);
    return {
      tab,
      tasks: ts.length,
      items: items.size,
      value,
      validated: ts.filter((t) => VALIDATED.has(t.status)).length,
      inProgress: ts.filter((t) => t.status === "In progress").length,
    };
  });

  const gapItems = new Set(tasks.map((t) => t.order_item_id).filter(Boolean) as string[]);
  let gapValue = 0;
  for (const i of gapItems) gapValue += Number(byItem.get(i)?.value_ref ?? 0);
  const highItems = new Set(tasks.filter((t) => ["G1", "G2", "G3", "G4", "G5", "G7"].includes(t.gap_tab)).map((t) => t.order_item_id).filter(Boolean) as string[]);
  let highPriorityValue = 0;
  for (const i of highItems) highPriorityValue += Number(byItem.get(i)?.value_ref ?? 0);

  const inScope = total.items - recon.na.items;
  const sortTags = <T extends { tag: string }>(m: Map<string, T>) => [...m.values()].sort((a, b) => a.tag.localeCompare(b.tag));

  return {
    total, recon, payout,
    reconTags: sortTags(rTags),
    payoutTags: sortTags(pTags),
    gaps,
    reconciledPct: inScope ? recon.reconciled.items / inScope : 0,
    gapTasks: tasks.length,
    gapValue,
    highPriorityValue,
    validated: tasks.filter((t) => VALIDATED.has(t.status)).length,
  };
}

// ---------------------------------------------------------------- gap detail

export type GapItem = {
  task_id: number;
  order_item_id: string | null;
  return_id: string | null;
  team: string;
  status: string;
  owner_name: string | null;
  what_to_check: string | null;
  finding: string | null;
  recon_tag: string | null;
  payout_tag: string | null;
  value_ref: number | null;
  amount_settled: number | null;
  order_id: string | null;
  sku: string | null;
  order_date: string | null;
};

export const GAP_PAGE_SIZE = 50;

export async function listGapItems(runId: number, tab: string, page: number, q: string) {
  let query = db().from("recon_tasks")
    .select("id, order_item_id, return_id, team, status, owner_name, what_to_check, finding", { count: "exact" })
    .eq("gap_tab", tab).lte("first_seen_run_id", runId).gte("last_seen_run_id", runId);
  if (q) query = query.or(`order_item_id.ilike.%${q.replace(/[^A-Za-z0-9-]/g, "")}%,return_id.ilike.%${q.replace(/[^A-Za-z0-9-]/g, "")}%`);
  const { data, count, error } = await query.order("id").range((page - 1) * GAP_PAGE_SIZE, page * GAP_PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const tasks = data ?? [];
  const ids = [...new Set(tasks.map((t) => t.order_item_id).filter(Boolean))] as string[];
  const [res, mo] = await Promise.all([
    ids.length ? db().from("recon_results").select("order_item_id, recon_tag, payout_tag, value_ref, amount_settled").eq("run_id", runId).in("order_item_id", ids) : { data: [] },
    ids.length ? db().from("recon_marketplace_order_items").select("order_item_id, order_id, sku, order_date").in("order_item_id", ids) : { data: [] },
  ]);
  const rMap = new Map((res.data ?? []).map((r) => [r.order_item_id, r]));
  const mMap = new Map((mo.data ?? []).map((m) => [m.order_item_id, m]));
  const rows: GapItem[] = tasks.map((t) => {
    const r = t.order_item_id ? rMap.get(t.order_item_id) : undefined;
    const m = t.order_item_id ? mMap.get(t.order_item_id) : undefined;
    return {
      task_id: t.id, order_item_id: t.order_item_id, return_id: t.return_id, team: t.team, status: t.status,
      owner_name: t.owner_name, what_to_check: t.what_to_check, finding: t.finding,
      recon_tag: r?.recon_tag ?? null, payout_tag: r?.payout_tag ?? null, value_ref: r?.value_ref ?? null, amount_settled: r?.amount_settled ?? null,
      order_id: m?.order_id ?? null, sku: m?.sku ?? null, order_date: m?.order_date ?? null,
    };
  });
  return { rows, total: count ?? 0 };
}

// ---------------------------------------------------------------- order lookup

/** Order items matching an OD order ID or an order item ID (exact match). */
export async function findOrder(q: string) {
  const term = q.trim().replace(/[^A-Za-z0-9-]/g, "");
  if (!term) return null;
  const field = /^OD/i.test(term) ? "order_id" : "order_item_id";
  const { data: items } = await db().from("recon_marketplace_order_items").select("*").eq(field, field === "order_id" ? term.toUpperCase() : term).order("order_item_id");
  if (!items?.length) return { term, items: [] as Record<string, unknown>[] };

  const orderIds = [...new Set(items.map((i) => i.order_id as string))];
  const itemIds = items.map((i) => i.order_item_id as string);
  const [results, oms, settlements, returns, tasks] = await Promise.all([
    db().from("recon_results").select("*").in("order_item_id", itemIds).order("run_id", { ascending: false }),
    db().from("recon_oms_order_items").select("*").in("display_order_code", orderIds),
    db().from("recon_settlement_lines").select("*").in("order_item_id", itemIds).order("payment_date"),
    db().from("recon_returns").select("*").in("order_item_id", itemIds),
    db().from("recon_tasks").select("*").in("order_item_id", itemIds),
  ]);
  return {
    term,
    items,
    results: results.data ?? [],
    oms: oms.data ?? [],
    settlements: settlements.data ?? [],
    returns: returns.data ?? [],
    tasks: tasks.data ?? [],
  };
}

export { tagCode };
