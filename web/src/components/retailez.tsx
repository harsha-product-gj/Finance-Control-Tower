// Building blocks shared by the RetailEZ recon screens.
import { Database } from "lucide-react";
import { fmtDateTime, fmtPeriod } from "@/lib/format";
import type { RezRun } from "@/lib/retailez/queries";
import { STATUS_META, statusId } from "@/lib/retailez/queries";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export function RezRunLine({ run }: { run: RezRun }) {
  return (
    <>Invoices and payments <b className="font-semibold text-ds-text">{fmtPeriod(run.order_period_from, run.order_period_to)}</b>
      <span className="text-ds-text-subtlest"> · {run.notes ?? `run ${run.id}`} · loaded {fmtDateTime(run.run_at)}</span></>
  );
}

export function RezEmpty({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card><EmptyState icon={<Database size={32} />} title="No RetailEZ run loaded yet">Load a run with ingest/retailez/load_to_supabase.py and it will show here.</EmptyState></Card>
    </>
  );
}

export function InvoiceStatus({ status }: { status: string }) {
  if (status.startsWith("Credit note")) return <Badge tone="discovery">Credit note</Badge>;
  const m = STATUS_META.find((s) => s.id === statusId(status));
  return <Badge tone={m?.tone ?? "neutral"}>{m?.label ?? status}</Badge>;
}

const TASK_TONE: Record<string, "neutral" | "information" | "success" | "warning" | "danger"> = {
  "Not started": "neutral", "In progress": "information", "Done - as expected": "success", "Done - issue found": "warning",
  "Need help": "danger", "No action needed": "neutral",
};
export function TaskStatus({ status }: { status: string }) {
  return <Badge tone={TASK_TONE[status] ?? "neutral"}>{status}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string | null }) {
  const p = priority ?? "";
  const tone = p.startsWith("High") ? "danger" : p.startsWith("Medium") ? "warning" : "neutral";
  return <Badge tone={tone}>{p.split(" – ")[0] || "—"}</Badge>;
}

