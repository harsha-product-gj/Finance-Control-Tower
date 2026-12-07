import { requireUser } from "@/lib/auth";
import { getRezData, inRange, pickRezRun } from "@/lib/retailez/queries";
import { fmtDate, fmtMoney, fmtMoneyShort, fmtMonth, fmtNum } from "@/lib/format";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile } from "@/components/recon";
import { RezEmpty, RezRunLine } from "@/components/retailez";

const TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "information"> = { Closed: "neutral", Confirmed: "information", Unconfirmed: "warning" };

export default async function RezPos({ searchParams }: PageProps<"/recon/retailez/pos">) {
  await requireUser();
  const sp = await searchParams;
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="RetailEZ PO stream" />;
  const { pos } = await getRezData(run.id);

  const byMonth = new Map<string, { pos: number; req: number; acc: number; rec: number; reqU: number; accU: number; recU: number }>();
  for (const p of pos) {
    const k = (p.order_date ?? "").slice(0, 7);
    const v = byMonth.get(k) ?? { pos: 0, req: 0, acc: 0, rec: 0, reqU: 0, accU: 0, recU: 0 };
    v.pos += 1; v.req += p.requested_cost; v.acc += p.accepted_cost; v.rec += p.received_cost;
    v.reqU += p.requested_units; v.accU += p.accepted_units; v.recU += p.received_units;
    byMonth.set(k, v);
  }
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const recent = pos.filter((p) => inRange(p.order_date, run.order_period_from, null)).sort((a, b) => (b.order_date ?? "").localeCompare(a.order_date ?? ""));
  const lastReceived = pos.filter((p) => p.received_units > 0).map((p) => p.order_date ?? "").sort().pop();
  const sum = (k: "requested_cost" | "received_cost") => recent.reduce((s, p) => s + p[k], 0);
  const unconfirmed = recent.filter((p) => p.status === "Unconfirmed");

  return (
    <>
      <PageHeader title="RetailEZ PO stream" description={<RezRunLine run={run} />} />
      <KpiRow>
        <KpiTile label={`POs since ${fmtDate(run.order_period_from)}`} value={fmtNum(recent.length)} note={`${fmtMoneyShort(sum("requested_cost"))} requested at cost`} />
        <KpiTile label="Received by Amazon" value={fmtMoneyShort(sum("received_cost"))} note={`Last PO with receipts: ${fmtDate(lastReceived ?? null)}`} />
        <KpiTile label="Waiting for confirmation" value={fmtNum(unconfirmed.length)} note={`${fmtMoneyShort(unconfirmed.reduce((s, p) => s + p.requested_cost, 0))} · auto-cancel if not confirmed`} />
      </KpiRow>

      <Card>
        <CardHeader title="By month (both Vendor Central accounts)" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>Order Month</th><th className="ds-num">POs</th><th className="ds-num">Units Requested</th><th className="ds-num">Accepted</th><th className="ds-num">Received</th><th className="ds-num">Requested Cost</th><th className="ds-num">Accepted Cost</th><th className="ds-num">Received Cost</th></tr></thead>
            <tbody>
              {months.map(([m, v]) => (
                <tr key={m}><td className="whitespace-nowrap">{fmtMonth(m)}</td><td className="ds-num">{fmtNum(v.pos)}</td><td className="ds-num">{fmtNum(v.reqU)}</td><td className="ds-num">{fmtNum(v.accU)}</td><td className="ds-num">{fmtNum(v.recU)}</td>
                  <td className="ds-num">{fmtMoneyShort(v.req)}</td><td className="ds-num">{fmtMoneyShort(v.acc)}</td><td className="ds-num">{fmtMoneyShort(v.rec)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader title={`POs since ${fmtDate(run.order_period_from)}`} />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>PO</th><th>Account</th><th>Order Date</th><th>Status</th><th>Ship To</th><th className="ds-num">Requested</th><th className="ds-num">Accepted</th><th className="ds-num">Received</th><th className="ds-num">Requested Cost</th></tr></thead>
            <tbody>
              {recent.map((p) => (
                <tr key={`${p.account}-${p.po}`}>
                  <td className="font-mono text-[13px]">{p.po}</td><td className="whitespace-nowrap text-ds-text-subtle">{p.account}</td><td className="whitespace-nowrap">{fmtDate(p.order_date)}</td>
                  <td><Badge tone={TONE[p.status ?? ""] ?? "neutral"}>{p.status ?? "—"}</Badge></td><td>{p.ship_to}</td>
                  <td className="ds-num">{fmtNum(p.requested_units)}</td><td className="ds-num">{fmtNum(p.accepted_units)}</td><td className="ds-num">{fmtNum(p.received_units)}</td><td className="ds-num">{fmtMoney(p.requested_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">Vendor Central PO export, Amazon cost price excl. GST. Tasks R10 (confirm or decline new POs) and R11 (why the PO stream stopped).</p>
      </Card>
    </>
  );
}
