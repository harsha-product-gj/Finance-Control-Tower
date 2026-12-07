// The control tower roadmap shown on /roadmap. Update a step's status here as work lands.
// done = shipped, doing = in progress (counts as half), todo = not started,
// later = parked: shown, but left out of the percentages until it is picked up.

export type StepStatus = "done" | "doing" | "todo" | "later";
export type Step = { label: string; status: StepStatus };
export type Phase = {
  n: number;
  title: string;
  /** What goes live, in one line. */
  outcome: string;
  who: string;
  /** What has to exist before this phase can start. */
  needs?: string;
  steps: Step[];
};

export const ROADMAP_UPDATED = "2026-12-02";

export const PHASES: Phase[] = [
  {
    n: 1, title: "Recon status", outcome: "Flipkart reconciliation status and progress, for the whole team", who: "Whole team",
    steps: [
      { label: "Flipkart Sep–Oct recon built and verified", status: "done" },
      { label: "November recon completed and added", status: "done" },
      { label: "Recon loaded into the database", status: "done" },
      { label: "Status app live: overview, payouts, gaps, order lookup", status: "done" },
      { label: "Downloads: recon workings in Excel", status: "doing" },
      { label: "Roles: admin, leadership, finance, ops, CA", status: "doing" },
      { label: "Every Monday: exports pulled, recon run and loaded automatically", status: "doing" },
      { label: "Google sign-in", status: "later" },
    ],
  },
  {
    n: 2, title: "All channels", outcome: "Amazon and RetailEZ reconciled, receivables by marketplace", who: "Finance",
    needs: "Amazon and RetailEZ report parsers",
    steps: [
      { label: "Amazon self-ship parser", status: "todo" },
      { label: "Amazon reconciliation", status: "todo" },
      { label: "RetailEZ recon built (Sep–Nov), owner tasks on the Google Sheet", status: "done" },
      { label: "RetailEZ loaded into the database and shown in the app", status: "done" },
      { label: "RetailEZ dues and ageing", status: "done" },
      { label: "Event discount share checked against RetailEZ emails", status: "doing" },
      { label: "Total business view across channels", status: "done" },
      { label: "Receivables ageing by marketplace", status: "doing" },
      { label: "Amazon and RetailEZ workings in Downloads", status: "doing" },
    ],
  },
  {
    n: 3, title: "Team workflow", outcome: "Owners work their gap tasks: on the Google Sheet now, in the app later", who: "Ops owners, finance",
    steps: [
      { label: "Gap tasks assigned to owners on the Google Sheet", status: "done" },
      { label: "Owner status carried over to each new weekly sheet", status: "done" },
      { label: "Owner task sheet in Downloads", status: "done" },
      { label: "Tasks by owner screen", status: "later" },
      { label: "Owners update status and findings in the app", status: "later" },
      { label: "Evidence upload on each task", status: "later" },
      { label: "Claims tracker with deadlines", status: "later" },
      { label: "Week-on-week change per run", status: "later" },
      { label: "Slack summary that links into the app", status: "later" },
    ],
  },
  {
    n: 4, title: "Data health", outcome: "Every feed checked on a schedule, with a daily alert", who: "Harsha, finance",
    needs: "Scheduled data pulls",
    steps: [
      { label: "Scheduled pulls for each source", status: "todo" },
      { label: "Feed load log: what loaded and when", status: "todo" },
      { label: "Row-count and format-change checks", status: "todo" },
      { label: "Daily 10 AM alert", status: "todo" },
    ],
  },
  {
    n: 5, title: "Cash", outcome: "8-week cash forecast and supplier payables", who: "Founders, finance",
    needs: "Courier bills and transfer prices read from email",
    steps: [
      { label: "Courier bill parsing", status: "todo" },
      { label: "Prime Comfort transfer price parsing", status: "todo" },
      { label: "Payables view", status: "todo" },
      { label: "8-week cash forecast", status: "todo" },
      { label: "Cash forecast workings in Downloads", status: "todo" },
    ],
  },
  {
    n: 6, title: "Margin", outcome: "Contribution margin per order, SKU and channel", who: "Founders, category",
    needs: "SKU cost sheet",
    steps: [
      { label: "SKU cost sheet", status: "todo" },
      { label: "Contribution margin per order", status: "todo" },
      { label: "Margin by SKU and channel", status: "todo" },
      { label: "Logistics cost vs rate card", status: "todo" },
      { label: "RTO cost", status: "todo" },
      { label: "Margin workings in Downloads", status: "todo" },
    ],
  },
  {
    n: 7, title: "P&L and control", outcome: "Monthly P&L, founders' summary and compliance in one place", who: "Founders, business head",
    needs: "Phases 3 to 6, Odoo access",
    steps: [
      { label: "Monthly P&L", status: "todo" },
      { label: "Monday founders' summary", status: "todo" },
      { label: "Compliance calendar", status: "todo" },
      { label: "Returns per unit and rupee", status: "todo" },
      { label: "Inventory ageing", status: "todo" },
      { label: "Net realisation", status: "todo" },
      { label: "Ads ROI", status: "todo" },
      { label: "Odoo sync", status: "todo" },
      { label: "CA pack: GST, TDS/TCS and books in CA formats", status: "todo" },
    ],
  },
];

export const NEXT_AFTER = "Packaged as an Intellsys template for other e-commerce ventures";

const WEIGHT: Record<StepStatus, number> = { done: 1, doing: 0.5, todo: 0, later: 0 };
/** Steps that count towards progress (parked ones don't). */
export const active = (steps: Step[]) => steps.filter((s) => s.status !== "later");
export const progress = (steps: Step[]) => {
  const a = active(steps);
  return a.length ? a.reduce((s, x) => s + WEIGHT[x.status], 0) / a.length : 0;
};
export type PhaseState = "done" | "active" | "next" | "planned";
/** Done when every step is done; the first unfinished phase is active, the one after it is next. */
export function phaseStates(phases: Phase[]): PhaseState[] {
  let seenActive = false, seenNext = false;
  return phases.map((p) => {
    if (active(p.steps).every((s) => s.status === "done")) return "done";
    if (!seenActive) { seenActive = true; return "active"; }
    if (!seenNext) { seenNext = true; return "next"; }
    return "planned";
  });
}
