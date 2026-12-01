import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { GAP_PAGE_SIZE, listGapItems, resolveScope } from "@/lib/recon/queries";
import { GAP_TABS, tagCode, tagLabel, VALIDATED } from "@/lib/recon/tags";
import { fmtDate, fmtMoney, fmtNum } from "@/lib/format";
import { Badge, buttonClass, Card, Empty, EmptyState, PageHeader } from "@/components/ui";
import { RunLine, ScopePicker } from "@/components/recon";

export default async function GapDetail({ params, searchParams }: PageProps<"/recon/gaps/[tab]">) {
  await requireUser();
  const { tab: raw } = await params;
  const tab = raw.toUpperCase();
  const meta = GAP_TABS[tab];
  if (!meta) notFound();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const scope = await resolveScope(sp);
  if (!scope) redirect("/recon");
  const { run, period, params: keep, qs } = scope;
  const page = Math.max(1, Number(str("page")) || 1);
  const q = str("q").trim();
  const { rows, total } = await listGapItems(run.id, tab, page, q, period);
  const pages = Math.max(1, Math.ceil(total / GAP_PAGE_SIZE));
  const base = new URLSearchParams({ ...keep, ...(q ? { q } : {}) }).toString();
  const href = (p: number) => `/recon/gaps/${tab}?${base}${base ? "&" : ""}page=${p}`;

  return (
    <>
      <Link href={`/recon/gaps${qs}`} className="mb-2 inline-flex items-center gap-1 text-ds-link hover:underline">
        <ChevronLeft size={16} aria-hidden /> All gaps
      </Link>
      <PageHeader title={<><span className="text-ds-text-subtlest">{tab}</span> {meta.name}</>} description={<>{meta.what} <span className="text-ds-text-subtlest">· <RunLine run={run} period={period} /></span></>} actions={<ScopePicker scope={scope} />} />

      <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
        {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input name="q" defaultValue={q} placeholder="Order item ID or return ID" className="ds-input h-8 w-64" />
        <button className={buttonClass("default")}>Search</button>
        {q && <Link href={`/recon/gaps/${tab}${qs}`} className={buttonClass("subtle")}>Clear</Link>}
        <span className="ml-auto text-ds-text-subtle">{fmtNum(total)} item{total === 1 ? "" : "s"} · team: {meta.team}</span>
      </form>

      <Card>
        {rows.length === 0 ? (
          <EmptyState title={q ? "No match" : "No open items"}>{q ? "Nothing in this gap matches that ID." : "This gap is clear for this run."}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Order Item ID</th><th>Order ID</th><th>SKU</th><th>Order Date</th>
                  {["G3", "G4", "G5", "G6"].includes(tab) && <th>Return ID</th>}
                  <th>Recon Tag</th><th>Payout Tag</th><th className="ds-num">Order Value</th><th className="ds-num">Net Settled</th><th>Check Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.task_id}>
                    <td className="font-mono text-[13px]">
                      {r.order_item_id ? <Link className="text-ds-link hover:underline" href={`/recon/orders?q=${r.order_item_id}`}>{r.order_item_id}</Link> : <Empty />}
                    </td>
                    <td className="font-mono text-[13px]">{r.order_id ? <Link className="text-ds-link hover:underline" href={`/recon/orders?q=${r.order_id}`}>{r.order_id}</Link> : <Empty />}</td>
                    <td className="max-w-56 truncate" title={r.sku ?? ""}>{r.sku ?? <Empty />}</td>
                    <td className="whitespace-nowrap">{r.order_date ? fmtDate(r.order_date) : <Empty />}</td>
                    {["G3", "G4", "G5", "G6"].includes(tab) && <td className="font-mono text-[13px]">{r.return_id ?? <Empty />}</td>}
                    <td title={tagLabel(r.recon_tag)} className="max-w-64 truncate">{r.recon_tag ? <><b>{tagCode(r.recon_tag)}</b> <span className="text-ds-text-subtle">{tagLabel(r.recon_tag)}</span></> : <Empty />}</td>
                    <td title={tagLabel(r.payout_tag)} className="whitespace-nowrap">{r.payout_tag ? <b>{tagCode(r.payout_tag)}</b> : <Empty />}</td>
                    <td className="ds-num">{r.value_ref == null ? <Empty /> : fmtMoney(r.value_ref)}</td>
                    <td className="ds-num">{r.amount_settled == null ? <Empty /> : fmtMoney(r.amount_settled)}</td>
                    <td><Badge tone={VALIDATED.has(r.status) ? "success" : r.status === "In progress" ? "information" : r.status === "Not as expected" ? "danger" : "neutral"}>{r.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {total > GAP_PAGE_SIZE && (
        <div className="mt-3 flex items-center gap-2 text-ds-text-subtle">
          {page > 1 && <Link className={buttonClass("subtle")} href={href(page - 1)}>‹ Previous</Link>}
          <span>Page <b className="text-ds-text">{page}</b> of {pages}</span>
          {page < pages && <Link className={buttonClass("subtle")} href={href(page + 1)}>Next ›</Link>}
          <span className="ml-auto">{fmtNum((page - 1) * GAP_PAGE_SIZE + 1)} – {fmtNum(Math.min(total, page * GAP_PAGE_SIZE))} of {fmtNum(total)}</span>
        </div>
      )}
    </>
  );
}
