import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getRezData, pickRezRun } from "@/lib/retailez/queries";
import { fmtDate, fmtMoneyShort, fmtNum } from "@/lib/format";
import { Card, PageHeader } from "@/components/ui";
import { PriorityBadge, RezEmpty, RezRunLine, TaskStatus } from "@/components/retailez";

export default async function RezTasks({ searchParams }: PageProps<"/recon/retailez/tasks">) {
  await requireUser();
  const sp = await searchParams;
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="RetailEZ tasks" />;
  const qs = sp.run ? `?run=${run.id}` : "";
  const { tasks } = await getRezData(run.id);
  const owners = [...new Set(tasks.map((t) => t.owner_name ?? "—"))];

  return (
    <>
      <PageHeader title="RetailEZ tasks" description={<RezRunLine run={run} />} />
      <Card>
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>Task</th><th>Owner</th><th>Priority</th><th className="ds-num">Items</th><th className="ds-num">Value</th><th>Due</th><th>Status</th><th className="min-w-96">What to check</th></tr></thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.task_id} className="align-top">
                  <td className="min-w-56"><Link className="text-ds-link hover:underline" href={`/recon/retailez/tasks/${t.task_id}${qs}`}><span className="font-semibold">{t.task_id}</span> {t.title}</Link></td>
                  <td className="whitespace-nowrap">{t.owner_name}</td>
                  <td><PriorityBadge priority={t.priority} /></td>
                  <td className="ds-num">{fmtNum(t.items)}</td>
                  <td className="ds-num">{fmtMoneyShort(t.value)}</td>
                  <td className="whitespace-nowrap">{fmtDate(t.due_date)}</td>
                  <td><TaskStatus status={t.status} /></td>
                  <td className="text-ds-text-subtle whitespace-pre-line">{t.what_to_check}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          {owners.length} owners. Same tasks as the RetailEZ task Google Sheet, where owners record what they found; status shows here once synced.
        </p>
      </Card>
    </>
  );
}
