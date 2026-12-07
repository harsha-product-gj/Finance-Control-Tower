import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getRezData, pickRezRun, statusId, type Invoice } from "@/lib/retailez/queries";
import { fmtDate, fmtMoney, fmtMoneyShort, fmtNum } from "@/lib/format";
import { buttonClass, Card, Empty, PageHeader } from "@/components/ui";
import { InvoiceStatus, RezEmpty, RezRunLine } from "@/components/retailez";

const FILTERS: { id: string; label: string; test: (i: Invoice) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "open", label: "Still to receive", test: (i) => ["Open - not due", "Open - overdue", "Short paid"].includes(i.recon_status) },
  { id: "overdue", label: "Overdue or short paid", test: (i) => ["Open - overdue", "Short paid"].includes(i.recon_status) },
  { id: "paid", label: "Paid", test: (i) => i.recon_status === "Paid" },
  { id: "verify", label: "July: verify", test: (i) => statusId(i.recon_status) === "Before window" },
  { id: "credit", label: "Credit notes", test: (i) => i.stream === "Credit note" },
];

export default async function RezInvoices({ searchParams }: PageProps<"/recon/retailez/invoices">) {
  await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const { run } = await pickRezRun(sp.run);
  if (!run) return <RezEmpty title="RetailEZ invoices" />;
  const { invoices } = await getRezData(run.id);
  const f = FILTERS.find((x) => x.id === str("status")) ?? FILTERS[0]!;
  const stream = ["DF", "PO"].includes(str("stream")) ? str("stream") : "";
  const q = str("q").trim().toLowerCase();
  const rows = invoices
    .filter(f.test)
    .filter((i) => !stream || i.stream === stream)
    .filter((i) => !q || `${i.invoice_no} ${i.odoo_ref ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) => (b.invoice_date ?? "").localeCompare(a.invoice_date ?? ""));
  const keep = (o: Record<string, string>) => {
    const p = new URLSearchParams({ ...(sp.run ? { run: String(run.id) } : {}), ...(f.id !== "all" ? { status: f.id } : {}), ...(stream ? { stream } : {}), ...(q ? { q } : {}), ...o });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return `/recon/retailez/invoices${s ? `?${s}` : ""}`;
  };
  const total = rows.reduce((s, i) => s + i.total, 0);
  const open = rows.reduce((s, i) => s + (i.stream === "Credit note" ? 0 : Math.max(0, i.open_amount)), 0);

  return (
    <>
      <PageHeader title="RetailEZ invoices" description={<RezRunLine run={run} />} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((x) => (
          <Link key={x.id} href={keep({ status: x.id === "all" ? "" : x.id })} className={buttonClass(x.id === f.id ? "selected" : "default")}>{x.label}</Link>
        ))}
        <span className="mx-1 h-5 w-px bg-ds-border" />
        {["", "DF", "PO"].map((s) => (
          <Link key={s || "both"} href={keep({ stream: s })} className={buttonClass(s === stream ? "selected" : "subtle")}>{s || "DF + PO"}</Link>
        ))}
        <form method="get" action="/recon/retailez/invoices" className="ml-auto flex items-center gap-2">
          {sp.run && <input type="hidden" name="run" value={String(run.id)} />}
          {f.id !== "all" && <input type="hidden" name="status" value={f.id} />}
          {stream && <input type="hidden" name="stream" value={stream} />}
          <input name="q" defaultValue={q} placeholder="Invoice, PO or order code" className="ds-input h-8 w-60" />
          <button className={buttonClass("default")}>Search</button>
        </form>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="ds-table">
            <thead><tr>
              <th>Invoice</th><th>Stream</th><th>State</th><th>PO / Order Ref</th><th>Invoice Date</th><th>Due Date</th>
              <th className="ds-num">Invoice Total</th><th className="ds-num">Paid on VC</th><th className="ds-num">Open</th><th className="ds-num">Days Overdue</th><th>Status</th><th>Odoo Says</th>
            </tr></thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.invoice_no}>
                  <td className="whitespace-nowrap font-mono text-[13px]">{i.invoice_no}</td>
                  <td>{i.stream}</td>
                  <td>{i.state ?? <Empty />}</td>
                  <td className="max-w-48 truncate font-mono text-[13px]" title={i.odoo_ref ?? ""}>{i.odoo_ref ?? <Empty />}</td>
                  <td className="whitespace-nowrap">{fmtDate(i.invoice_date)}</td>
                  <td className="whitespace-nowrap">{fmtDate(i.due_date)}</td>
                  <td className="ds-num">{fmtMoney(i.total)}</td>
                  <td className="ds-num">{i.paid_vc ? fmtMoney(i.paid_vc) : <Empty />}</td>
                  <td className="ds-num">{i.stream !== "Credit note" && i.open_amount > 1 ? fmtMoney(i.open_amount) : <Empty />}</td>
                  <td className="ds-num">{i.days_overdue != null && i.days_overdue > 0 && i.open_amount > 1 && i.stream !== "Credit note" ? fmtNum(i.days_overdue) : <Empty />}</td>
                  <td><InvoiceStatus status={i.recon_status} /></td>
                  <td className="text-ds-text-subtle">{i.odoo_payment_state === "not_paid" ? "Not paid" : (i.odoo_payment_state ?? "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ds-border px-4 py-3 text-xs text-ds-text-subtlest">
          {fmtNum(rows.length)} rows · {fmtMoneyShort(total)} invoiced · {fmtMoneyShort(open)} open. Paid on VC counts Vendor Central payments in the window pulled. Odoo does not record RetailEZ payments yet, so it shows every invoice as not paid (task R09).
        </p>
      </Card>
    </>
  );
}
