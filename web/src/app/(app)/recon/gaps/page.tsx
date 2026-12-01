import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { pickRun, summarizeRun } from "@/lib/recon/queries";
import { GAP_TABS } from "@/lib/recon/tags";
import { fmtMoneyShort, fmtNum } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";
import { KpiRow, KpiTile, Meter, RunLine, RunPicker } from "@/components/recon";

const PRIORITY_TONE = { High: "danger", Medium: "warning", Low: "neutral" } as const;

export default async function GapsPage({ searchParams }: PageProps<"/recon/gaps">) {
  await requireUser();
  const sp = await searchParams;
  const { runs, run } = await pickRun(typeof sp.run === "string" ? sp.run : undefined);
  if (!run) redirect("/recon");
  const s = await summarizeRun(run.id);
  const runQs = runs[0]?.id === run.id ? "" : `?run=${run.id}`;

  return (
    <>
      <PageHeader title="Gaps" description={<RunLine run={run} />} actions={runs.length > 1 ? <RunPicker runs={runs} current={run} /> : undefined} />
      <KpiRow>
        <KpiTile label="Open gap items" value={fmtNum(s.gapTasks)} note={`${fmtMoneyShort(s.gapValue)} order value`} />
        <KpiTile label="High-priority gap value" value={fmtMoneyShort(s.highPriorityValue)} note="G1–G5 and G7" />
        <KpiTile label="Validated by the team" value={fmtNum(s.validated)} note={`of ${fmtNum(s.gapTasks)} items`} />
      </KpiRow>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {s.gaps.map((g) => {
          const meta = GAP_TABS[g.tab]!;
          return (
            <Link key={g.tab} href={`/recon/gaps/${g.tab}${runQs}`}
              className="ds-focus flex flex-col rounded-ds-large border border-ds-border bg-ds-surface p-4 hover:bg-ds-surface-hovered">
              <div className="flex items-start gap-2">
                <h2 className="ds-heading-small"><span className="text-ds-text-subtlest">{g.tab}</span> {meta.name}</h2>
                <span className="ml-auto"><Badge tone={PRIORITY_TONE[meta.priority]}>{meta.priority}</Badge></span>
              </div>
              <p className="mt-2 flex-1 text-ds-text-subtle">{meta.what}</p>
              <div className="mt-4 flex items-end gap-6">
                <div><p className="text-xs text-ds-text-subtle">Items</p><p className="text-xl tabular-nums">{fmtNum(g.tasks)}</p></div>
                <div><p className="text-xs text-ds-text-subtle">Order value</p><p className="text-xl tabular-nums">{fmtMoneyShort(g.value)}</p></div>
                <div className="ml-auto text-right text-xs text-ds-text-subtlest">{meta.team}</div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-ds-text-subtle">
                <Meter value={g.tasks ? g.validated / g.tasks : 0} label={`${g.tab} validated`} />
                <span className="shrink-0 tabular-nums">{fmtNum(g.validated)} validated</span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
