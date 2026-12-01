import Link from "next/link";
import { ArrowRight, Database } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { resolveScope, summarizeRun } from "@/lib/recon/queries";
import { GAP_TABS, PAYOUT_GROUPS, RECON_GROUPS } from "@/lib/recon/tags";
import { fmtMoneyShort, fmtNum, fmtPct } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile, EarlierOrdersNote, Meter, RunLine, ScopePicker, SegmentBar } from "@/components/recon";

const PRIORITY_TONE = { High: "danger", Medium: "warning", Low: "neutral" } as const;

export default async function ReconOverview({ searchParams }: PageProps<"/recon">) {
  await requireUser();
  const sp = await searchParams;
  const scope = await resolveScope(sp);
  if (!scope) {
    return (
      <>
        <PageHeader title="Flipkart reconciliation" />
        <Card><EmptyState icon={<Database size={32} />} title="No recon runs loaded yet">Load a run with the Flipkart recon pipeline and it will show here.</EmptyState></Card>
      </>
    );
  }
  const { runs, run, period, qs: runQs } = scope;
  const s = await summarizeRun(run.id, period);
  const unpaid = s.payout.pending.items + s.payout.disputed.items;
  const unpaidValue = s.payout.pending.value + s.payout.disputed.value;

  return (
    <>
      <PageHeader
        title="Flipkart reconciliation"
        description={<RunLine run={run} period={period} />}
        actions={<ScopePicker scope={scope} />}
      />
      <EarlierOrdersNote count={s.earlierOrderGaps} />

      <KpiRow>
        <KpiTile label="Order items" value={fmtNum(s.total.items)} note={`${fmtMoneyShort(s.total.value)} order value`} />
        <KpiTile label="Reconciled" value={fmtPct(s.reconciledPct)} note={`${fmtNum(s.recon.reconciled.items)} of ${fmtNum(s.total.items - s.recon.na.items)} in-scope items`} />
        <KpiTile label="Payouts received" value={fmtMoneyShort(s.total.settled)} note={`${fmtNum(s.payout.paid.items)} items paid in full`} href={`/recon/payouts${runQs}`} />
        <KpiTile label="Unpaid or zero payout" value={fmtNum(unpaid)} note={`${fmtMoneyShort(unpaidValue)} order value`} href={`/recon/payouts${runQs}`} />
        <KpiTile label="Open gap items" value={fmtNum(s.gapTasks)} note={`${fmtMoneyShort(s.highPriorityValue)} in high-priority gaps`} href={`/recon/gaps${runQs}`} />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Reconciliation status" />
          <div className="p-4">
            <SegmentBar
              segments={RECON_GROUPS.map((g) => ({ id: g.id, label: g.label, help: g.help, color: g.color, value: s.recon[g.id].items }))}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Payout status" actions={<Link className="text-ds-link hover:underline" href={`/recon/payouts${runQs}`}>Details</Link>} />
          <div className="p-4">
            <SegmentBar
              segments={PAYOUT_GROUPS.map((g) => ({
                id: g.id, label: g.label, help: g.help, color: g.color, value: s.payout[g.id].items,
                note: g.id === "paid" ? `${fmtMoneyShort(s.payout.paid.settled)} received` : s.payout[g.id].value ? `${fmtMoneyShort(s.payout[g.id].value)} order value` : undefined,
              }))}
            />
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Gaps to clear"
          actions={<Link className="text-ds-link hover:underline" href={`/recon/gaps${runQs}`}>All gaps</Link>}
        >
          <span className="text-ds-text-subtle">
            {fmtNum(s.validated)} of {fmtNum(s.gapTasks)} validated by the team
          </span>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead>
              <tr>
                <th>Gap</th>
                <th>Priority</th>
                <th>Team</th>
                <th className="ds-num">Items</th>
                <th className="ds-num">Order Value</th>
                <th className="min-w-40">Validated</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {s.gaps.map((g) => {
                const meta = GAP_TABS[g.tab]!;
                return (
                  <tr key={g.tab}>
                    <td>
                      <Link href={`/recon/gaps/${g.tab}${runQs}`} className="text-ds-link hover:underline">
                        <span className="font-semibold">{g.tab}</span> {meta.name}
                      </Link>
                    </td>
                    <td><Badge tone={PRIORITY_TONE[meta.priority]}>{meta.priority}</Badge></td>
                    <td className="text-ds-text-subtle">{meta.team}</td>
                    <td className="ds-num">{fmtNum(g.tasks)}</td>
                    <td className="ds-num">{fmtMoneyShort(g.value)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Meter value={g.tasks ? g.validated / g.tasks : 0} label={`${g.tab} validated`} />
                        <span className="w-16 shrink-0 text-right tabular-nums text-ds-text-subtle">{fmtNum(g.validated)}/{fmtNum(g.tasks)}</span>
                      </div>
                    </td>
                    <td>
                      <Link href={`/recon/gaps/${g.tab}${runQs}`} aria-label={`Open ${g.tab}`} className="text-ds-icon-subtle hover:text-ds-icon">
                        <ArrowRight size={16} aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          Order value is the Flipkart order value of the items in each gap; an item can sit in more than one gap. Owners update their checks in the Ops Google Sheet for now, so validation shows here once statuses are synced.
        </p>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Progress across runs" actions={<Link className="text-ds-link hover:underline" href="/recon/runs">Run history</Link>} />
        <div className="p-4 text-ds-text-subtle">
          {runs.length < 2
            ? "This is the first run. From the next weekly run (Mondays), this shows how many gaps closed and how the reconciled share moved."
            : <Link className="text-ds-link hover:underline" href="/recon/runs">Compare {runs.length} runs</Link>}
        </div>
      </Card>
    </>
  );
}
