import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getRezData, getTaskItems, pickRezRun } from "@/lib/retailez/queries";
import { fmtDate, fmtMoney, fmtMoneyShort, fmtNum } from "@/lib/format";
import { buttonClass, Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { PriorityBadge, RezEmpty, TaskStatus } from "@/components/retailez";

const MAX = 500;

function Cell({ v }: { v: unknown }) {
  if (v == null || v === "") return <Empty />;
  if (typeof v === "number") return <>{fmtNum(v)}</>;
  return <>{String(v)}</>;
}

export default async function RezTask({ params, searchParams }: PageProps<"/recon/retailez/tasks/[task]">) {
  await requireUser();
  const id = (await params).task.toUpperCase();
  const sp = await searchParams;
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="RetailEZ task" />;
  const qs = sp.run ? `?run=${run.id}` : "";
  const task = (await getRezData(run.id)).tasks.find((t) => t.task_id === id);
  if (!task) notFound();
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const all = await getTaskItems(run.id, id);
  const items = q ? all.filter((i) => JSON.stringify(i.details).toLowerCase().includes(q)) : all;
  const cols = Object.keys(all[0]?.details ?? {});
  const numeric = new Set(cols.filter((c) => all.every((i) => i.details[c] == null || typeof i.details[c] === "number")));

  return (
    <>
      <Link href={`/recon/retailez/tasks${qs}`} className="mb-2 inline-flex items-center gap-1 text-ds-link hover:underline"><ChevronLeft size={16} aria-hidden /> All tasks</Link>
      <PageHeader title={<><span className="text-ds-text-subtlest">{task.task_id}</span> {task.title}</>} description={<>{task.description}</>} />

      <Card className="mb-4">
        <dl className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[160px_1fr]">
          <dt className="text-ds-text-subtle">Owner</dt><dd>{task.owner_name}</dd>
          <dt className="text-ds-text-subtle">Priority · due</dt><dd className="flex items-center gap-2"><PriorityBadge priority={task.priority} /> {task.priority} · due {fmtDate(task.due_date)}</dd>
          <dt className="text-ds-text-subtle">Status</dt><dd><TaskStatus status={task.status} /></dd>
          <dt className="text-ds-text-subtle">What to check</dt><dd className="whitespace-pre-line">{task.what_to_check}</dd>
          <dt className="text-ds-text-subtle">Where to check</dt><dd>{task.where_to_check}</dd>
          <dt className="text-ds-text-subtle">What to confirm</dt><dd>{task.what_to_fill}</dd>
          <dt className="text-ds-text-subtle">Items · value</dt><dd>{fmtNum(task.items)} · {fmtMoney(task.value)}</dd>
        </dl>
      </Card>

      <Card>
        <CardHeader title="Items to check">
          <span className="text-ds-text-subtle">{fmtNum(items.length)}{q ? ` of ${fmtNum(all.length)}` : ""} · {fmtMoneyShort(items.reduce((s, i) => s + Math.abs(i.amount ?? 0), 0))}</span>
        </CardHeader>
        <form method="get" className="flex flex-wrap items-center gap-2 border-b border-ds-border px-4 py-3">
          {sp.run && <input type="hidden" name="run" value={String(run.id)} />}
          <input name="q" defaultValue={q} placeholder="Search invoice, PO, note, payment…" className="ds-input h-8 w-72" />
          <button className={buttonClass("default")}>Search</button>
        </form>
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr>{cols.map((c) => <th key={c} className={numeric.has(c) ? "ds-num" : ""}>{c}</th>)}<th>Status</th><th>What Was Found</th></tr></thead>
            <tbody>
              {items.slice(0, MAX).map((i) => (
                <tr key={i.id}>
                  {cols.map((c) => <td key={c} className={numeric.has(c) ? "ds-num" : "whitespace-nowrap"}><Cell v={i.details[c]} /></td>)}
                  <td><TaskStatus status={i.status} /></td>
                  <td>{i.finding ?? <Empty />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length > MAX && <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">Showing the first {MAX} of {fmtNum(items.length)}. Search to narrow, or use the task sheet for the full list.</p>}
      </Card>
    </>
  );
}
