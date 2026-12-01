import Link from "next/link";
import { FileSearch } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { findOrder } from "@/lib/recon/queries";
import { GAP_TABS, PAYOUT_GROUPS, payoutGroup, RECON_GROUPS, reconGroup, tagCode, tagLabel } from "@/lib/recon/tags";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import { Badge, buttonClass, Card, CardHeader, Empty, EmptyState, PageHeader } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ds-text-subtle">{label}</dt>
      <dd className="mt-0.5">{children ?? <Empty />}</dd>
    </div>
  );
}

const v = (x: unknown) => (x == null || x === "" ? <Empty /> : String(x));

function SmallTable({ cols, rows }: { cols: [string, (r: Row) => React.ReactNode, boolean?][]; rows: Row[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="ds-table">
        <thead><tr>{cols.map(([h, , num]) => <th key={h} className={num ? "ds-num" : ""}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map(([h, f, num]) => <td key={h} className={num ? "ds-num" : ""}>{f(r) ?? <Empty />}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function OrderLookup({ searchParams }: PageProps<"/recon/orders">) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const found = q ? await findOrder(q) : null;
  const rMeta = Object.fromEntries(RECON_GROUPS.map((g) => [g.id, g]));
  const pMeta = Object.fromEntries(PAYOUT_GROUPS.map((g) => [g.id, g]));

  return (
    <>
      <PageHeader title="Order lookup" description="The full trail of a Flipkart order: Flipkart status, Unicommerce line, each payout, returns and gap checks." />
      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="OD… order ID or order item ID" className="ds-input w-full max-w-md" autoFocus={!q} />
        <button className={buttonClass("primary", "h-10")}>Look up</button>
      </form>

      {!q ? (
        <Card><EmptyState icon={<FileSearch size={32} />} title="Search an order">Paste a Flipkart order ID (starts with OD) or an order item ID.</EmptyState></Card>
      ) : !found || found.items.length === 0 ? (
        <Card><EmptyState icon={<FileSearch size={32} />} title="Not found">No Flipkart order or order item matches “{q}” in the loaded recon windows.</EmptyState></Card>
      ) : (
        <div className="space-y-4">
          {found.items.map((it: Row) => {
            const id = it.order_item_id as string;
            const results = (found.results ?? []).filter((r: Row) => r.order_item_id === id);
            const latest = results[0];
            const oms = (found.oms ?? []).filter((o: Row) => o.sku === it.sku || o.sale_order_item_code === latest?.oms_sale_order_item_code);
            const pays = (found.settlements ?? []).filter((s: Row) => s.order_item_id === id);
            const rets = (found.returns ?? []).filter((s: Row) => s.order_item_id === id);
            const tasks = (found.tasks ?? []).filter((s: Row) => s.order_item_id === id);
            const rg = latest ? rMeta[reconGroup(latest.recon_tag, latest.gap_tab)] : null;
            const pg = latest ? pMeta[payoutGroup(latest.payout_tag)] : null;
            return (
              <Card key={id}>
                <CardHeader title={<span className="font-mono">{id}</span>}>
                  <span className="text-ds-text-subtle">Order <span className="font-mono">{it.order_id}</span></span>
                  {rg && <Badge tone={rg.tone}>{rg.label}</Badge>}
                  {pg && <Badge tone={pg.tone}>{pg.label}</Badge>}
                </CardHeader>
                <dl className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="SKU">{v(it.sku)}</Field>
                  <Field label="Flipkart status">{v(it.order_item_status)}</Field>
                  <Field label="Fulfilment">{v(it.fulfilment_type)}</Field>
                  <Field label="Order value">{fmtMoney(it.item_value)}</Field>
                  <Field label="Ordered">{fmtDateTime(it.order_date)}</Field>
                  <Field label="Dispatched">{fmtDateTime(it.dispatched_date)}</Field>
                  <Field label="Delivered">{fmtDateTime(it.delivery_date)}</Field>
                  <Field label="Cancelled">{fmtDateTime(it.cancellation_date)}</Field>
                  <Field label="Fulfilment match">{latest?.recon_tag ? <><b>{tagCode(latest.recon_tag)}</b> {tagLabel(latest.recon_tag)}</> : null}</Field>
                  <Field label="Payout">{latest?.payout_tag ? <><b>{tagCode(latest.payout_tag)}</b> {tagLabel(latest.payout_tag)}</> : null}</Field>
                  <Field label="Net settled">{latest ? fmtMoney(latest.amount_settled) : null}</Field>
                  <Field label="Gap">{latest?.gap_tab ? <Link className="text-ds-link hover:underline" href={`/recon/gaps/${latest.gap_tab}`}>{latest.gap_tab} {GAP_TABS[latest.gap_tab]?.name}</Link> : null}</Field>
                </dl>

                <div className="border-t border-ds-border px-4 pt-3 pb-1"><h3 className="ds-heading-xsmall">Payouts in the Flipkart ledger</h3></div>
                {pays.length ? (
                  <SmallTable rows={pays} cols={[
                    ["Txn", (r) => r.txn_no], ["Payment Date", (r) => fmtDate(r.payment_date)], ["Reason", (r) => r.reason],
                    ["Status", (r) => r.txn_status], ["NEFT / UTR", (r) => r.neft_utr && <span className="font-mono text-[13px]">{r.neft_utr}</span>],
                    ["Amount", (r) => fmtMoney(r.amount), true],
                  ]} />
                ) : <p className="px-4 pb-4 text-ds-text-subtle">No ledger lines for this item.</p>}

                <div className="border-t border-ds-border px-4 pt-3 pb-1"><h3 className="ds-heading-xsmall">Unicommerce</h3></div>
                {oms.length ? (
                  <SmallTable rows={oms} cols={[
                    ["Sale Order Item", (r) => <span className="font-mono text-[13px]">{r.sale_order_item_code?.slice(0, 8)}</span>],
                    ["Facility", (r) => r.facility], ["Item Status", (r) => r.item_status], ["Courier", (r) => r.courier],
                    ["AWB", (r) => r.awb], ["Courier Status", (r) => r.courier_status], ["Dispatched", (r) => fmtDate(r.dispatch_date)],
                    ["Delivered", (r) => fmtDate(r.delivery_time)], ["Price", (r) => fmtMoney(r.selling_price), true],
                  ]} />
                ) : <p className="px-4 pb-4 text-ds-text-subtle">No Unicommerce line matched.</p>}

                {rets.length > 0 && (
                  <>
                    <div className="border-t border-ds-border px-4 pt-3 pb-1"><h3 className="ds-heading-xsmall">Returns</h3></div>
                    <SmallTable rows={rets} cols={[
                      ["Return ID", (r) => <span className="font-mono text-[13px]">{r.return_id}</span>], ["Type", (r) => r.return_type],
                      ["Status", (r) => r.return_status], ["Reason", (r) => [r.reason, r.sub_reason].filter(Boolean).join(" · ")],
                      ["Expectation", (r) => r.expectation], ["Approved", (r) => fmtDate(r.approval_date)], ["Completed", (r) => fmtDate(r.completion_date)],
                    ]} />
                  </>
                )}

                {tasks.length > 0 && (
                  <>
                    <div className="border-t border-ds-border px-4 pt-3 pb-1"><h3 className="ds-heading-xsmall">Gap checks</h3></div>
                    <SmallTable rows={tasks} cols={[
                      ["Gap", (r) => `${r.gap_tab} ${GAP_TABS[r.gap_tab]?.name ?? ""}`], ["Team", (r) => r.team],
                      ["What To Check", (r) => <span className="block max-w-md">{r.what_to_check}</span>], ["Status", (r) => <Badge>{r.status}</Badge>], ["Finding", (r) => r.finding],
                    ]} />
                  </>
                )}
                <div className="h-2" />
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
