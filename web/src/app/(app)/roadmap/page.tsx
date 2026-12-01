import { Check, CircleDashed, CirclePause, Flag, LoaderCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { active, NEXT_AFTER, PHASES, phaseStates, progress, ROADMAP_UPDATED, type PhaseState, type StepStatus } from "@/lib/roadmap";
import { fmtDate } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";

const STATE: Record<PhaseState, { label: string; tone: "success" | "information" | "warning" | "neutral"; ring: string }> = {
  done: { label: "Done", tone: "success", ring: "var(--ds-background-success-bold)" },
  active: { label: "In progress", tone: "information", ring: "var(--ds-background-information-bold)" },
  next: { label: "Up next", tone: "warning", ring: "var(--ds-background-warning-bold)" },
  planned: { label: "Planned", tone: "neutral", ring: "var(--ds-border-bold)" },
};

/** Progress ring with the percentage in the middle. */
function Ring({ value, size = 56, stroke = 6, color, label }: { value: number; size?: number; stroke?: number; color: string; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.round(value * 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${pct}% complete`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ds-background-neutral)" strokeWidth={stroke} />
        {value > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${Math.max(value * c, 0.01)} ${c}`} />
        )}
      </svg>
      <span className="absolute inset-0 grid place-items-center font-semibold tabular-nums" style={{ fontSize: size * 0.26 }}>{pct}%</span>
    </div>
  );
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "done")
    return <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ds-background-success-bold text-ds-text-inverse"><Check size={13} strokeWidth={3} aria-hidden /></span>;
  if (status === "doing")
    return <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ds-background-information text-ds-icon-information"><LoaderCircle size={14} strokeWidth={2.5} aria-hidden /></span>;
  if (status === "later")
    return <span className="grid h-5 w-5 shrink-0 place-items-center text-ds-icon-subtlest"><CirclePause size={18} strokeWidth={1.75} aria-hidden /></span>;
  return <span className="grid h-5 w-5 shrink-0 place-items-center text-ds-icon-subtlest"><CircleDashed size={18} strokeWidth={1.75} aria-hidden /></span>;
}

const STEP_LABEL: Record<StepStatus, string> = { done: "Done", doing: "In progress", todo: "Not started", later: "Parked for later" };

export default async function RoadmapPage() {
  await requireUser();
  const states = phaseStates(PHASES);
  const all = PHASES.flatMap((p) => p.steps);
  const overall = progress(all);
  const doneSteps = all.filter((s) => s.status === "done").length;
  const counted = active(all).length;
  const parked = all.length - counted;
  const current = PHASES[states.indexOf("active")];

  return (
    <>
      <PageHeader
        title="Control tower roadmap"
        description={<>Seven phases from reconciliation to a full P&amp;L, built in this order. Updated {fmtDate(ROADMAP_UPDATED)}.</>}
      />

      {/* Journey: overall ring, then each phase as a node on one line */}
      <section className="mb-6 rounded-ds-large border border-ds-border bg-ds-surface p-4 md:p-6" aria-label="Overall progress">
        <div className="flex flex-wrap items-center gap-6">
          <Ring value={overall} size={104} stroke={10} color="var(--ds-background-success-bold)" label="Whole roadmap" />
          <div className="min-w-0">
            <p className="text-xs text-ds-text-subtle">Whole roadmap</p>
            <p className="text-[28px] leading-8 tabular-nums">{doneSteps} of {counted} steps done</p>
            {parked > 0 && <p className="text-xs text-ds-text-subtlest">{parked} more parked for later, not counted</p>}
            {current && <p className="mt-1 text-ds-text-subtle">Now building: <b className="text-ds-text">Phase {current.n}, {current.title}</b></p>}
          </div>
        </div>

        <ol className="mt-6 grid grid-cols-[repeat(8,minmax(88px,1fr))] overflow-x-auto pb-1">
          {PHASES.map((p, i) => {
            const st = STATE[states[i]!];
            const v = progress(p.steps);
            return (
              <li key={p.n} className="relative flex flex-col items-center px-1 text-center">
                {/* connector to the next node */}
                <span aria-hidden className="absolute top-7 left-1/2 h-0.5 w-full"
                  style={{ background: states[i] === "done" ? "var(--ds-background-success-bold)" : "var(--ds-border)" }} />
                <a href={`#phase-${p.n}`} className="ds-focus relative z-10 rounded-full bg-ds-surface">
                  <Ring value={v} color={st.ring} label={`Phase ${p.n} ${p.title}`} />
                </a>
                <span className="mt-2 text-xs text-ds-text-subtlest">Phase {p.n}</span>
                <span className={`text-sm leading-tight ${states[i] === "active" ? "font-semibold text-ds-text" : "text-ds-text-subtle"}`}>{p.title}</span>
              </li>
            );
          })}
          <li className="relative flex flex-col items-center px-1 text-center">
            <span className="relative z-10 grid h-14 w-14 place-items-center rounded-full border-2 border-dashed border-ds-border bg-ds-surface text-ds-icon-subtle">
              <Flag size={20} aria-hidden />
            </span>
            <span className="mt-2 text-xs text-ds-text-subtlest">Then</span>
            <span className="text-sm leading-tight text-ds-text-subtle">Template</span>
          </li>
        </ol>
      </section>

      {/* Each phase: timeline node, ring, bar and its steps */}
      <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[19px] before:w-0.5 before:bg-ds-border md:before:left-[23px]">
        {PHASES.map((p, i) => {
          const state = states[i]!;
          const st = STATE[state];
          const v = progress(p.steps);
          const done = p.steps.filter((s) => s.status === "done").length;
          const steps = active(p.steps);
          const later = p.steps.length - steps.length;
          return (
            <li key={p.n} id={`phase-${p.n}`} className="relative flex scroll-mt-20 gap-3 md:gap-4">
              <span className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold md:h-12 md:w-12 md:text-base ${
                state === "done" ? "border-ds-background-success-bold bg-ds-background-success-bold text-ds-text-inverse"
                : state === "active" ? "border-ds-background-information-bold bg-ds-background-information text-ds-text-information"
                : "border-ds-border bg-ds-surface text-ds-text-subtle"}`}>
                {state === "done" ? <Check size={18} strokeWidth={3} aria-hidden /> : p.n}
              </span>

              <article className={`min-w-0 flex-1 rounded-ds-large border bg-ds-surface p-4 ${state === "active" ? "border-ds-border-selected" : "border-ds-border"}`}>
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="ds-heading-small">Phase {p.n} · {p.title}</h2>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    <p className="mt-1 text-ds-text-subtle">{p.outcome}</p>
                    <p className="mt-1 text-xs text-ds-text-subtlest">Who: {p.who}{p.needs && <> · Needs first: {p.needs}</>}</p>
                  </div>
                  <Ring value={v} size={64} stroke={7} color={st.ring} label={`Phase ${p.n} ${p.title}`} />
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <div className="flex h-2 flex-1 gap-[2px] overflow-hidden rounded-full" aria-hidden>
                    {steps.map((s) => (
                      <span key={s.label} className="h-full flex-1"
                        style={{ background: s.status === "done" ? "var(--ds-background-success-bold)" : s.status === "doing" ? "var(--ds-background-information-bold)" : "var(--ds-background-neutral)" }} />
                    ))}
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-ds-text-subtle">{done}/{steps.length} steps{later > 0 && <> · {later} later</>}</span>
                </div>

                <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {p.steps.map((s) => (
                    <li key={s.label} className="flex items-start gap-2">
                      <StepIcon status={s.status} />
                      <span className={s.status === "done" ? "text-ds-text" : s.status === "doing" ? "font-medium text-ds-text" : s.status === "later" ? "text-ds-text-subtlest" : "text-ds-text-subtle"}>
                        {s.label}{s.status === "later" && <span className="ml-1.5 text-xs" aria-hidden>· Later</span>}<span className="sr-only"> ({STEP_LABEL[s.status]})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          );
        })}
        <li className="relative flex gap-3 md:gap-4">
          <span className="relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-dashed border-ds-border bg-ds-surface text-ds-icon-subtle md:h-12 md:w-12">
            <Flag size={18} aria-hidden />
          </span>
          <p className="self-center text-ds-text-subtle">{NEXT_AFTER}</p>
        </li>
      </ol>
    </>
  );
}
