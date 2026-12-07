import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { DEDUCTION_LABEL, DEDUCTIONS, getRezData, pickRezRun, summarizeRez } from "@/lib/retailez/queries";
import { fmtDate, fmtMoneyShort, fmtMonth, fmtNum } from "@/lib/format";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile, SegmentBar } from "@/components/recon";
import { PriorityBadge, RezEmpty, RezRunLine, TaskStatus } from "@/components/retailez";

const BRIDGE: { cat: string; label: string }[] = [
  { cat: "DF invoice", label: "DF invoices paid" },
  { cat: "PO invoice", label: "PO invoices paid" },
  { cat: "Balance transfer", label: "Balance transfers" },
  { cat: "Debit (offset by balance transfer)", label: "Debits offset by balance transfers" },
  ...DEDUCTIONS.map((c) => ({ cat: c, label: `Less: ${DEDUCTION_LABEL[c]!.toLowerCase()}` })),
  { cat: "Discount share (CCOGS pair, nets to 0)", label: "CCOGS pairs (net to zero)" },
  { cat: "Other", label: "Other" },
];

export default async function RetailEzOverview({ searchParams }: PageProps<"/recon/retailez">) {
  await requireUser();
  const sp = await searchParams;
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="Amazon (RetailEZ) reconciliation" />;
  const qs = sp.run ? `?run=${run.id}` : "";
  const s = summarizeRez(await getRezData(run.id), run);
  const bridgeTotal = [...s.byCat.values()].reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="Amazon (RetailEZ) reconciliation" description={<RezRunLine run={run} />} />

      <KpiRow>
        <KpiTile label="Invoiced" value={fmtMoneyShort(s.invoiced)} note={`${fmtNum(s.invoiceCount)} invoices · DF ${fmtMoneyShort(s.invoicedDf)}, PO ${fmtMoneyShort(s.invoicedPo)}`} href={`/recon/retailez/invoices${qs}`} />
        <KpiTile label="Payments received" value={fmtMoneyShort(s.received)} note={`${fmtNum(s.paymentCount)} payments, after deductions`} href={`/recon/retailez/payments${qs}`} />
        <KpiTile label="Deducted by RetailEZ" value={fmtMoneyShort(-s.deductions)} note="Discount share, returns, shortages, TDS" href={`/recon/retailez/payments${qs}`} />
        <KpiTile label="Still to receive" value={fmtMoneyShort(s.openReceivable)} note={`${fmtMoneyShort(s.overdue)} overdue or short paid`} href={`/recon/retailez/invoices${qs}${qs ? "&" : "?"}status=open`} />
        <KpiTile label="Open tasks" value={fmtNum(s.openTasks.length)} note={`of ${s.tasks.length} owner tasks`} href={`/recon/retailez/tasks${qs}`} />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Invoice status" actions={<Link className="text-ds-link hover:underline" href={`/recon/retailez/invoices${qs}`}>Invoices</Link>} />
          <div className="p-4">
            <SegmentBar unit="invoices" segments={s.status.map((x) => ({ id: x.id, label: x.label, help: x.help, color: x.color, value: x.count, note: `${fmtMoneyShort(x.value)}${x.open ? " open" : ""}` }))} />
            <p className="mt-2 text-xs text-ds-text-subtlest">All Odoo invoices to RetailEZ from July, matched to Vendor Central payments. Credit notes are on the Invoices screen.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Where the payments came from" actions={<Link className="text-ds-link hover:underline" href={`/recon/retailez/payments${qs}`}>Payments</Link>} />
          <table className="ds-table">
            <tbody>
              {BRIDGE.filter((b) => Math.abs(s.byCat.get(b.cat) ?? 0) >= 1).map((b) => (
                <tr key={b.cat}><td>{b.label}</td><td className="ds-num">{fmtMoneyShort(s.byCat.get(b.cat) ?? 0)}</td></tr>
              ))}
              <tr className="font-semibold"><td>Payments received</td><td className="ds-num">{fmtMoneyShort(bridgeTotal)}</td></tr>
            </tbody>
          </table>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Owner tasks" actions={<Link className="text-ds-link hover:underline" href={`/recon/retailez/tasks${qs}`}>All tasks</Link>} />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>Task</th><th>Owner</th><th>Priority</th><th className="ds-num">Items</th><th className="ds-num">Value</th><th>Due</th><th>Status</th><th aria-label="Open" /></tr></thead>
            <tbody>
              {s.tasks.map((t) => (
                <tr key={t.task_id}>
                  <td><Link className="text-ds-link hover:underline" href={`/recon/retailez/tasks/${t.task_id}${qs}`}><span className="font-semibold">{t.task_id}</span> {t.title}</Link></td>
                  <td className="text-ds-text-subtle">{t.owner_name}</td>
                  <td><PriorityBadge priority={t.priority} /></td>
                  <td className="ds-num">{fmtNum(t.items)}</td>
                  <td className="ds-num">{fmtMoneyShort(t.value)}</td>
                  <td className="whitespace-nowrap">{fmtDate(t.due_date)}</td>
                  <td><TaskStatus status={t.status} /></td>
                  <td><Link href={`/recon/retailez/tasks/${t.task_id}${qs}`} aria-label={`Open ${t.task_id}`} className="text-ds-icon-subtle hover:text-ds-icon"><ArrowRight size={16} aria-hidden /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">Owners update their checks in the RetailEZ task Google Sheet for now; status shows here once synced. Values are invoice or note amounts incl. GST, PO values at Amazon cost.</p>
      </Card>

      <Card className="mt-4">
        <CardHeader title="By month" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr>
              <th>Month</th><th className="ds-num">DF Dispatched</th><th className="ds-num">DF Invoiced</th><th className="ds-num">PO Invoiced</th><th className="ds-num">Credit Notes</th>
              <th className="ds-num">Payments Received</th><th className="ds-num">Deducted</th><th className="ds-num">Units Returned</th><th className="ds-num">PO Requested</th><th className="ds-num">PO Received</th>
            </tr></thead>
            <tbody>
              {s.months.map((m) => (
                <tr key={m.month}>
                  <td className="whitespace-nowrap">{fmtMonth(m.month)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.dfDispatched)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.invoicedDf)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.invoicedPo)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.creditNotes)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.received)}</td>
                  <td className="ds-num">{fmtMoneyShort(-m.deductions)}</td>
                  <td className="ds-num">{fmtNum(m.returnUnits)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.poRequested)}</td>
                  <td className="ds-num">{fmtMoneyShort(m.poReceived)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          DF dispatched is the Unicommerce value of REZ_DF orders dispatched in the month. Invoices are by Odoo invoice date, payments and deductions by payment date, returns by Vendor Central return date, POs by order date (Amazon cost, excl. GST).
        </p>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Receivables by age" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>Stream</th>{s.buckets.map((b) => <th key={b} className="ds-num">{b}</th>)}<th className="ds-num">Total</th></tr></thead>
            <tbody>
              {s.ageing.map((a) => (
                <tr key={a.stream}><td>{a.stream === "DF" ? "Direct fulfilment" : "Purchase orders"}</td>{a.v.map((v, k) => <td key={k} className="ds-num">{fmtMoneyShort(v)}</td>)}<td className="ds-num font-semibold">{fmtMoneyShort(a.total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">Open invoices by days past due (due = invoice date + 30 days where Odoo has no due date). July invoices waiting for payment proof are not included.</p>
      </Card>
    </>
  );
}
