import "server-only";
import { db } from "@/lib/supabase/server";
import type { Role } from "@/lib/roles";

// Downloads: Excel workings for each roadmap module, in a private Supabase Storage bucket.
// Layout: <folder>/<sub>/<batch>/<file>, with <batch>/_batch.json describing the batch and its files.
// Files are only ever handed out as short-lived signed links, after a role check.
export const BUCKET = "workings";

export type Sub = { id: string; label: string };
export type Folder = {
  id: string;
  label: string;
  /** What lives here, one line. */
  about: string;
  /** Roadmap phase(s) that fill this folder. */
  phase: string;
  roles: Role[];
  subs: Sub[];
};

const MONEY: Role[] = ["admin", "leadership", "finance"];
export const FOLDERS: Folder[] = [
  { id: "recon", label: "Reconciliation", about: "Marketplace payout and fulfilment recon, every run", phase: "Phases 1 and 2",
    roles: ["admin", "leadership", "finance", "ops", "ca"],
    subs: [{ id: "flipkart", label: "Flipkart" }, { id: "amazon", label: "Amazon" }, { id: "retailez", label: "RetailEZ" }] },
  { id: "receivables", label: "Receivables", about: "What each marketplace owes, by age", phase: "Phase 2",
    roles: MONEY, subs: [{ id: "ageing", label: "Ageing" }] },
  { id: "tasks", label: "Team tasks", about: "Gap tasks by owner, with status carried week to week", phase: "Phase 3",
    roles: ["admin", "leadership", "finance", "ops"], subs: [{ id: "owners", label: "Owner task sheets" }] },
  { id: "cash", label: "Cash", about: "8-week cash forecast and supplier payables", phase: "Phase 5",
    roles: MONEY, subs: [{ id: "forecast", label: "Forecast" }, { id: "payables", label: "Payables" }] },
  { id: "margin", label: "Margin", about: "Contribution margin by order, SKU and channel", phase: "Phase 6",
    roles: MONEY, subs: [{ id: "contribution", label: "Contribution margin" }] },
  { id: "pnl", label: "P&L", about: "Monthly P&L and founders' summaries", phase: "Phase 7",
    roles: MONEY, subs: [{ id: "monthly", label: "Monthly P&L" }] },
  { id: "ca", label: "CA pack", about: "Filing formats per return, agreed with the CA. Until then the CA uses the reconciliation workbooks", phase: "Phase 7",
    roles: ["admin", "leadership", "finance", "ca"],
    subs: [{ id: "gst", label: "GST" }, { id: "tds-tcs", label: "TDS and TCS" }, { id: "books", label: "Books and audit" }] },
];

export const folderById = (id: string) => FOLDERS.find((f) => f.id === id);
export const canOpen = (f: Folder, role: Role) => f.roles.includes(role);

export type BatchFile = { name: string; title: string; description?: string; size?: number };
export type Batch = {
  path: string;
  title: string;
  /** e.g. "Orders 1 Sep – 30 Nov 2026" */
  period?: string;
  note?: string;
  createdAt: string;
  files: BatchFile[];
};

async function listDir(prefix: string) {
  const { data, error } = await db().storage.from(BUCKET).list(prefix, { limit: 1000, sortBy: { column: "name", order: "desc" } });
  if (error) return [];
  return data;
}

/** Batches in one sub-folder, newest first. */
export async function listBatches(folder: string, sub: string): Promise<Batch[]> {
  const prefix = `${folder}/${sub}`;
  const dirs = (await listDir(prefix)).filter((e) => e.id === null);
  const batches = await Promise.all(dirs.map(async (d): Promise<Batch | null> => {
    const path = `${prefix}/${d.name}`;
    const [{ data: blob }, entries] = await Promise.all([db().storage.from(BUCKET).download(`${path}/_batch.json`), listDir(path)]);
    if (!blob) return null;
    const meta = JSON.parse(await blob.text()) as Omit<Batch, "path">;
    const sizes = new Map(entries.map((e) => [e.name, (e.metadata as { size?: number } | null)?.size]));
    return { ...meta, path, files: meta.files.filter((f) => sizes.has(f.name)).map((f) => ({ ...f, size: sizes.get(f.name) })) };
  }));
  return batches.filter((b): b is Batch => !!b).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Count of batches per sub-folder, for the folder overview. */
export async function countBatches(folder: Folder) {
  const counts = await Promise.all(folder.subs.map(async (s) => (await listDir(`${folder.id}/${s.id}`)).filter((e) => e.id === null).length));
  return Object.fromEntries(folder.subs.map((s, i) => [s.id, counts[i]!]));
}

/** A one-minute signed link that downloads the file under its own name. */
export async function signedLink(path: string) {
  const name = path.split("/").pop()!;
  const { data, error } = await db().storage.from(BUCKET).createSignedUrl(path, 60, { download: name });
  return error ? null : data.signedUrl;
}
