import { requireUser } from "@/lib/auth";
import { DEDUCTION_LABEL, DEDUCTIONS, getRezData, pickRezRun } from "@/lib/retailez/queries";
import { fmtDate, fmtMoney, fmtMoneyShort, fmtNum } from "@/lib/format";
import { Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { RezEmpty, RezRunLine } from "@/components/retailez";

export default async function RezPayments({ searchParams }: PageProps<"/recon/retailez/payments">) {
  await requireUser();
  const sp = await searchParams;
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="RetailEZ payments" />;
  const { payments, lines } = await getRezData(run.id);

  type P = { inv: number; invCount: number; ded: Record<string, number>; other: number };
  const per = new Map<string, P>();
  for (const l of lines) {
    const p = per.get(l.payment_no) ?? { inv: 0, invCount: 0, ded: {}, other: 0 };
    if (l.category === "DF invoice" || l.category === "PO invoice") { p.inv += l.amount_paid; p.invCount += 1; }
    else if ((DEDUCTIONS as readonly string[]).includes(l.category)) p.ded[l.category] = (p.ded[l.category] ?? 0) + l.amount_paid;
    else p.other += l.amount_paid;
    per.set(l.payment_no, p);
  }
  const rows = [...payments].sort((a, b) => (b.payment_date ?? "").localeCompare(a.payment_date ?? ""));
  const tot = { amount: 0, inv: 0, other: 0, ded: {} as Record<string, number> };
  for (const p of payments) {
    const x = per.get(p.payment_no);
    tot.amount += p.amount; tot.inv += x?.inv ?? 0; tot.other += x?.other ?? 0;
    for (const c of DEDUCTIONS) tot.ded[c] = (tot.ded[c] ?? 0) + (x?.ded[c] ?? 0);
  }

  const notes = new Map<string, { count: number; amount: number }>();
  for (const l of lines.filter((x) => x.category === "Discount share (allowance notes)")) {
    const k = l.reference ?? "—";
    const v = notes.get(k) ?? { count: 0, amount: 0 };
    v.count += 1; v.amount += l.amount_paid; notes.set(k, v);
  }

  return (
    <>
      <PageHeader title="RetailEZ payments" description={<RezRunLine run={run} />} />
      <Card>
        <CardHeader title="Payments and what was deducted" />
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr>
              <th>Payment</th><th>Date</th><th className="ds-num">Invoices Paid</th><th className="ds-num">Invoice Amount</th>
              {DEDUCTIONS.map((c) => <th key={c} className="ds-num">{DEDUCTION_LABEL[c]}</th>)}
              <th className="ds-num">Other</th><th className="ds-num">Received</th>
            </tr></thead>
            <tbody>
              {rows.map((p) => {
                const x = per.get(p.payment_no);
                return (
                  <tr key={p.payment_no}>
                    <td className="font-mono text-[13px]">{p.payment_no}</td>
                    <td className="whitespace-nowrap">{fmtDate(p.payment_date)}</td>
                    <td className="ds-num">{x?.invCount ? fmtNum(x.invCount) : <Empty />}</td>
                    <td className="ds-num">{x?.inv ? fmtMoney(x.inv) : <Empty />}</td>
                    {DEDUCTIONS.map((c) => <td key={c} className="ds-num">{x?.ded[c] ? fmtMoney(x.ded[c]) : <Empty />}</td>)}
                    <td className="ds-num">{x?.other && Math.abs(x.other) >= 1 ? fmtMoney(x.other) : <Empty />}</td>
                    <td className="ds-num font-semibold">{fmtMoney(p.amount)}</td>
                  </tr>
                );
              })}
              <tr className="font-semibold">
                <td>Total</td><td>{fmtNum(payments.length)} payments</td><td />
                <td className="ds-num">{fmtMoneyShort(tot.inv)}</td>
                {DEDUCTIONS.map((c) => <td key={c} className="ds-num">{fmtMoneyShort(tot.ded[c])}</td>)}
                <td className="ds-num">{fmtMoneyShort(tot.other)}</td>
                <td className="ds-num">{fmtMoneyShort(tot.amount)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          From the Vendor Central remittance of each payment. Negative = deducted from the payout. Other covers balance transfers, the debits they offset and CCOGS pairs that net to zero.
        </p>
      </Card>

      <Card className="mt-4">
        <CardHeader title="Discount share deducted, by agreement" />
        <table className="ds-table">
          <thead><tr><th>Agreement / Reference</th><th className="ds-num">Notes</th><th className="ds-num">Deducted</th></tr></thead>
          <tbody>
            {[...notes.entries()].sort((a, b) => a[1].amount - b[1].amount).map(([k, v]) => (
              <tr key={k}><td className="font-mono text-[13px]">{k}</td><td className="ds-num">{fmtNum(v.count)}</td><td className="ds-num">{fmtMoney(-v.amount)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">Each should match the SKU-level CCOGS calculation RetailEZ emails after the sale event (task R04).</p>
      </Card>
    </>
  );
}
