import Link from "next/link";
import { Database } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { pickRun, summarizeRun, type Period } from "@/lib/recon/queries";
import { getItemMonths, getRunResults } from "@/lib/recon/queries";
import { payoutGroup } from "@/lib/recon/tags";
import { getRezData, pickRezRun, rezByMonth, summarizeRez, DEDUCTIONS } from "@/lib/retailez/queries";
import { fmtMoneyShort, fmtMonth, fmtMonthRange, fmtNum, fmtPct } from "@/lib/format";
import { buttonClass, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile } from "@/components/recon";

// Total business: Flipkart and Amazon (RetailEZ) side by side on one basis.
// Billable sales = what the channel should pay us for the month's business:
//   Flipkart: order value of items that owe a payout (cancelled, RTO and returned items left out), by order month.
//   RetailEZ: invoices raised (DF + PO, incl. GST), by invoice date.
// Received = paid so far against those sales. Still to receive = open, not yet paid.
// Deducted = Flipkart fees on paid items (order value less net payout); RetailEZ discount share, returns, shortages, TDS (by payment date).

type Row = { sales: number; received: number; deducted: number; toReceive: number; atRisk: number; issues: number };
const zero = (): Row => ({ sales: 0, received: 0, deducted: 0, toReceive: 0, atRisk: 0, issues: 0 });
const MONTH_RE = /^\d{4}-\d{2}$/;

export default async function Overall({ searchParams }: PageProps<"/recon/overall">) {
  await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [{ run: fk }, { run: rez }] = await Promise.all([pickRun(), pickRezRun()]);
  if (!fk && !rez) {
    return (<><PageHeader title="Total business" /><Card><EmptyState icon={<Database size={32} />} title="No recon runs loaded yet" /></Card></>);
  }

  // ---- Flipkart, per order month
  const fkMonths = new Map<string, Row>();
  if (fk) {
    const [rows, monthOf] = await Promise.all([getRunResults(fk.id), getItemMonths()]);
    for (const r of rows) {
      const m = monthOf.get(r.order_item_id); if (!m) continue;
      const g = payoutGroup(r.payout_tag);
      if (g === "nodue" || g === "notyet") continue;
      const x = fkMonths.get(m) ?? zero();
      const v = Number(r.value_ref ?? 0), st = Number(r.amount_settled ?? 0);
      x.sales += v; x.received += st;
      if (g === "paid") x.deducted += v - st;
      if (g === "pending") x.toReceive += v;
      if (g === "disputed") x.atRisk += v;
      fkMonths.set(m, x);
    }
  }
  // ---- RetailEZ, per invoice month (deductions by payment month)
  const rezMonths = new Map<string, Row>();
  let rezSummary: ReturnType<typeof summarizeRez> | null = null;
  if (rez) {
    const d = await getRezData(rez.id);
    rezSummary = summarizeRez(d, rez);
    for (const [m, v] of rezByMonth(d, rez)) rezMonths.set(m, { ...zero(), sales: v.sales, received: v.received, toReceive: v.toReceive - v.overdue, atRisk: v.overdue });
    for (const l of d.lines) {
      if (!(DEDUCTIONS as readonly string[]).includes(l.category) || !l.payment_date) continue;
      const m = l.payment_date.slice(0, 7);
      const x = rezMonths.get(m) ?? zero(); x.deducted -= l.amount_paid; rezMonths.set(m, x);
    }
  }

  const allMonths = [...new Set([...fkMonths.keys(), ...rezMonths.keys()])].filter((m) =>
    (!fk || (m >= (fk.order_period_from ?? "").slice(0, 7) && m <= (fk.order_period_to ?? "9999").slice(0, 7))) ||
    (!!rez && m >= (rez.order_period_from ?? "").slice(0, 7) && m <= (rez.order_period_to ?? "9999").slice(0, 7))).sort();
  let from = MONTH_RE.test(str("from")) && allMonths.includes(str("from")) ? str("from") : allMonths[0]!;
  let to = MONTH_RE.test(str("to")) && allMonths.includes(str("to")) ? str("to") : allMonths[allMonths.length - 1]!;
  if (from > to) [from, to] = [to, from];
  const months = allMonths.filter((m) => m >= from && m <= to);
  const full = from === allMonths[0] && to === allMonths[allMonths.length - 1];
  const period: Period = full ? null : { from, to };

  const sum = (src: Map<string, Row>) => months.reduce((a, m) => {
    const x = src.get(m); if (!x) return a;
    return { sales: a.sales + x.sales, received: a.received + x.received, deducted: a.deducted + x.deducted, toReceive: a.toReceive + x.toReceive, atRisk: a.atRisk + x.atRisk, issues: 0 };
  }, zero());
  const fkT = sum(fkMonths), rezT = sum(rezMonths);
  if (fk) fkT.issues = (await summarizeRun(fk.id, period)).gapTasks;
  if (rezSummary) rezT.issues = rezSummary.openTasks.length;
  const total: Row = {
    sales: fkT.sales + rezT.sales, received: fkT.received + rezT.received, deducted: fkT.deducted + rezT.deducted,
    toReceive: fkT.toReceive + rezT.toReceive, atRisk: fkT.atRisk + rezT.atRisk, issues: fkT.issues + rezT.issues,
  };
  const channels = [
    { name: "Flipkart", href: "/recon", r: fkT, issueLabel: "gap items", loaded: !!fk },
    { name: "Amazon (RetailEZ)", href: "/recon/retailez", r: rezT, issueLabel: "tasks", loaded: !!rez },
  ];
  const sel = "ds-input h-8 w-auto pr-8";

  return (
    <>
      <PageHeader
        title="Total business"
        description={<>Flipkart and Amazon (RetailEZ) together, <b className="font-semibold text-ds-text">{fmtMonthRange(from, to)}</b>. Other channels join as their recon goes live.</>}
        actions={
          <form method="get" className="flex items-center gap-2">
            <label className="text-ds-text-subtle" htmlFor="from">From</label>
            <select id="from" name="from" defaultValue={from} className={sel}>{allMonths.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select>
            <label className="text-ds-text-subtle" htmlFor="to">To</label>
            <select id="to" name="to" defaultValue={to} className={sel}>{allMonths.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select>
            <button className={buttonClass("default")}>Show</button>
          </form>
        }
      />

      <KpiRow>
        <KpiTile label="Billable sales" value={fmtMoneyShort(total.sales)} note="What the channels should pay for this business" />
        <KpiTile label="Received" value={fmtMoneyShort(total.received)} note={`${total.sales ? fmtPct(total.received / total.sales) : "—"} of billable sales`} />
        <KpiTile label="Deducted" value={fmtMoneyShort(total.deducted)} note="Fees, discount share, returns, shortages, TDS" />
        <KpiTile label="Still to receive" value={fmtMoneyShort(total.toReceive)} note="Within the payment cycle" />
        <KpiTile label="At risk" value={fmtMoneyShort(total.atRisk)} note="Overdue, short paid, or zero payout" />
        <KpiTile label="Open issues" value={fmtNum(total.issues)} note="Flipkart gap items + RetailEZ tasks" />
      </KpiRow>

      <Card>
        <CardHeader title="By channel" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr><th>Channel</th><th className="ds-num">Billable Sales</th><th className="ds-num">Share</th><th className="ds-num">Received</th><th className="ds-num">Deducted</th><th className="ds-num">Still to Receive</th><th className="ds-num">At Risk</th><th className="ds-num">Open Issues</th></tr></thead>
            <tbody>
              {channels.map((c) => (
                <tr key={c.name}>
                  <td><Link className="text-ds-link hover:underline" href={c.href}>{c.name}</Link>{!c.loaded && <span className="ml-2 text-xs text-ds-text-subtlest">not loaded</span>}</td>
                  <td className="ds-num">{fmtMoneyShort(c.r.sales)}</td>
                  <td className="ds-num">{total.sales ? fmtPct(c.r.sales / total.sales) : "—"}</td>
                  <td className="ds-num">{fmtMoneyShort(c.r.received)}</td>
                  <td className="ds-num">{fmtMoneyShort(c.r.deducted)}</td>
                  <td className="ds-num">{fmtMoneyShort(c.r.toReceive)}</td>
                  <td className="ds-num">{fmtMoneyShort(c.r.atRisk)}</td>
                  <td className="ds-num">{fmtNum(c.r.issues)} <span className="text-xs text-ds-text-subtlest">{c.issueLabel}</span></td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td>Total</td><td className="ds-num">{fmtMoneyShort(total.sales)}</td><td className="ds-num">100%</td><td className="ds-num">{fmtMoneyShort(total.received)}</td>
                <td className="ds-num">{fmtMoneyShort(total.deducted)}</td><td className="ds-num">{fmtMoneyShort(total.toReceive)}</td><td className="ds-num">{fmtMoneyShort(total.atRisk)}</td><td className="ds-num">{fmtNum(total.issues)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader title="By month" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead>
              <tr><th rowSpan={2}>Month</th><th colSpan={3} className="text-center">Billable Sales</th><th colSpan={3} className="text-center">Received</th><th rowSpan={2} className="ds-num">Still to Receive</th><th rowSpan={2} className="ds-num">At Risk</th></tr>
              <tr><th className="ds-num">Flipkart</th><th className="ds-num">RetailEZ</th><th className="ds-num">Total</th><th className="ds-num">Flipkart</th><th className="ds-num">RetailEZ</th><th className="ds-num">Total</th></tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const a = fkMonths.get(m) ?? zero(), b = rezMonths.get(m) ?? zero();
                return (
                  <tr key={m}>
                    <td className="whitespace-nowrap">{fmtMonth(m)}</td>
                    <td className="ds-num">{fmtMoneyShort(a.sales)}</td><td className="ds-num">{fmtMoneyShort(b.sales)}</td><td className="ds-num font-semibold">{fmtMoneyShort(a.sales + b.sales)}</td>
                    <td className="ds-num">{fmtMoneyShort(a.received)}</td><td className="ds-num">{fmtMoneyShort(b.received)}</td><td className="ds-num font-semibold">{fmtMoneyShort(a.received + b.received)}</td>
                    <td className="ds-num">{fmtMoneyShort(a.toReceive + b.toReceive)}</td>
                    <td className="ds-num">{fmtMoneyShort(a.atRisk + b.atRisk)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="space-y-1 border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          <p><b>Billable sales</b> · Flipkart: order value (incl. GST) of items placed in the month that owe a payout; cancelled, RTO and returned items are left out. RetailEZ: invoices raised in the month (direct fulfilment + POs, incl. GST).</p>
          <p><b>Received</b> is paid so far against those sales; for Flipkart it is the net payout after fees. <b>Deducted</b> · Flipkart: fees on paid items (order value less payout). RetailEZ: discount share, returns, shortages and TDS, by payment date.</p>
          <p><b>At risk</b> · Flipkart: delivered or charged items with zero or recovered payout. RetailEZ: overdue and short-paid invoices. Flipkart recon run {fk?.id ?? "—"}, RetailEZ run {rez?.id ?? "—"}.</p>
        </div>
      </Card>
    </>
  );
}
