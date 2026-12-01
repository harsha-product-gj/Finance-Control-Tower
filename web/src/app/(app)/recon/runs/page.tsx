import Link from "next/link";
import { History } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { resolveScope, summarizeRun } from "@/lib/recon/queries";
import { fmtDateTime, fmtMoneyShort, fmtMonthRange, fmtNum, fmtPct, fmtPeriod } from "@/lib/format";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ScopePicker } from "@/components/recon";

function Delta({ v, good, fmt }: { v: number | null; good: "up" | "down"; fmt: (n: number) => string }) {
  if (v == null || v === 0) return <span className="ds-empty">—</span>;
  const better = good === "up" ? v > 0 : v < 0;
  return <span className={better ? "text-ds-text-success" : "text-ds-text-danger"}>{v > 0 ? "+" : "−"}{fmt(Math.abs(v))}</span>;
}

export default async function RunsPage({ searchParams }: PageProps<"/recon/runs">) {
  await requireUser();
  const scope = await resolveScope({ ...(await searchParams), run: undefined });
  const runs = scope?.runs ?? [];
  const period = scope?.period ?? null;
  const sums = await Promise.all(runs.map((r) => summarizeRun(r.id, period)));
  const monthQs = period ? `from=${period.from}&to=${period.to}` : "";

  return (
    <>
      <PageHeader title="Run history" description={<>Every reconciliation run, newest first. Change is against the previous run.{period && <> Showing orders from <b className="font-semibold text-ds-text">{fmtMonthRange(period.from, period.to)}</b>.</>}</>}
        actions={scope ? <ScopePicker scope={scope} showRun={false} /> : undefined} />
      <Card>
        {runs.length === 0 ? (
          <EmptyState icon={<History size={32} />} title="No runs yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Run</th><th>Orders Placed</th><th>Run At</th>
                  <th className="ds-num">Order Items</th><th className="ds-num">Reconciled</th><th className="ds-num">Change</th>
                  <th className="ds-num">Open Gap Items</th><th className="ds-num">Change</th>
                  <th className="ds-num">Received</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r, i) => {
                  const s = sums[i]!;
                  const prev = sums[i + 1];
                  return (
                    <tr key={r.id}>
                      <td><Link className="text-ds-link hover:underline" href={i === 0 ? `/recon${monthQs ? `?${monthQs}` : ""}` : `/recon?run=${r.id}${monthQs ? `&${monthQs}` : ""}`}>Run {r.id}</Link>{i === 0 && <span className="ml-2 text-xs text-ds-text-subtlest">latest</span>}</td>
                      <td className="whitespace-nowrap">{fmtPeriod(r.order_period_from, r.order_period_to)}</td>
                      <td className="whitespace-nowrap">{fmtDateTime(r.run_at)}</td>
                      <td className="ds-num">{fmtNum(s.total.items)}</td>
                      <td className="ds-num">{fmtPct(s.reconciledPct)}</td>
                      <td className="ds-num"><Delta v={prev ? s.reconciledPct - prev.reconciledPct : null} good="up" fmt={(n) => `${(n * 100).toFixed(1)} pts`} /></td>
                      <td className="ds-num">{fmtNum(s.gapTasks)}</td>
                      <td className="ds-num"><Delta v={prev ? s.gapTasks - prev.gapTasks : null} good="down" fmt={fmtNum} /></td>
                      <td className="ds-num">{fmtMoneyShort(s.total.settled)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          Weekly runs every Monday cover orders from 1 Sep to the run week, so order counts grow run to run. Runs whose load failed are hidden.
        </p>
      </Card>
    </>
  );
}
