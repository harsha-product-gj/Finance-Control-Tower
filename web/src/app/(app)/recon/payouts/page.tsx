import { requireUser } from "@/lib/auth";
import { pickRun, summarizeRun } from "@/lib/recon/queries";
import { PAYOUT_GROUPS, RECON_GROUPS, tagCode, tagLabel } from "@/lib/recon/tags";
import { fmtMoney, fmtMoneyShort, fmtNum } from "@/lib/format";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile, RunLine, RunPicker } from "@/components/recon";
import { redirect } from "next/navigation";

export default async function PayoutsPage({ searchParams }: PageProps<"/recon/payouts">) {
  await requireUser();
  const sp = await searchParams;
  const { runs, run } = await pickRun(typeof sp.run === "string" ? sp.run : undefined);
  if (!run) redirect("/recon");
  const s = await summarizeRun(run.id);
  const pMeta = Object.fromEntries(PAYOUT_GROUPS.map((g) => [g.id, g]));
  const rMeta = Object.fromEntries(RECON_GROUPS.map((g) => [g.id, g]));

  return (
    <>
      <PageHeader
        title="Payouts and status tags"
        description={<RunLine run={run} />}
        actions={runs.length > 1 ? <RunPicker runs={runs} current={run} /> : undefined}
      />

      <KpiRow>
        <KpiTile label="Received from Flipkart" value={fmtMoneyShort(s.total.settled)} note="Net of fees, TCS, TDS and recoveries" />
        <KpiTile label="Paid in full" value={fmtNum(s.payout.paid.items)} note={`${fmtMoneyShort(s.payout.paid.value)} order value`} />
        <KpiTile label="Pending" value={fmtNum(s.payout.pending.items)} note={`${fmtMoneyShort(s.payout.pending.value)} order value`} />
        <KpiTile label="Zero or recovered" value={fmtNum(s.payout.disputed.items)} note={`${fmtMoneyShort(s.payout.disputed.settled)} net settled`} />
      </KpiRow>

      <Card>
        <CardHeader title="Payout tags (P0–P6)" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead>
              <tr><th>Tag</th><th>Payout Status</th><th>Group</th><th className="ds-num">Items</th><th className="ds-num">Order Value</th><th className="ds-num">Net Settled</th></tr>
            </thead>
            <tbody>
              {s.payoutTags.map((t) => (
                <tr key={t.tag}>
                  <td className="font-semibold">{tagCode(t.tag)}</td>
                  <td>{tagLabel(t.tag)}</td>
                  <td><Badge tone={pMeta[t.group]!.tone}>{pMeta[t.group]!.label}</Badge></td>
                  <td className="ds-num">{fmtNum(t.b.items)}</td>
                  <td className="ds-num">{fmtMoney(t.b.value)}</td>
                  <td className="ds-num">{fmtMoney(t.b.settled)}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3} className="font-semibold">Total</td>
                <td className="ds-num font-semibold">{fmtNum(s.total.items)}</td>
                <td className="ds-num font-semibold">{fmtMoney(s.total.value)}</td>
                <td className="ds-num font-semibold">{fmtMoney(s.total.settled)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Fulfilment match tags (F00–F91)" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead>
              <tr><th>Tag</th><th>Flipkart vs Unicommerce</th><th>Status</th><th className="ds-num">Items</th><th className="ds-num">Order Value</th><th className="ds-num">Net Settled</th></tr>
            </thead>
            <tbody>
              {s.reconTags.map((t) => (
                <tr key={t.tag}>
                  <td className="font-semibold">{tagCode(t.tag)}</td>
                  <td>{tagLabel(t.tag)}</td>
                  <td><Badge tone={rMeta[t.group]!.tone}>{rMeta[t.group]!.label}</Badge></td>
                  <td className="ds-num">{fmtNum(t.b.items)}</td>
                  <td className="ds-num">{fmtMoney(t.b.value)}</td>
                  <td className="ds-num">{fmtMoney(t.b.settled)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          Order value is Flipkart&apos;s order value per item. Net settled is the sum of the item&apos;s ledger lines (payments minus recoveries) in the Flipkart P&amp;L report.
        </p>
      </Card>
    </>
  );
}
