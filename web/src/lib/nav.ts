// Navigation model: apps in the left rail (one per control-tower module), each with its own module list.
// "soon" apps follow the roadmap and light up as each phase ships.

export type IconName =
  | "recon" | "receivables" | "cash" | "margin" | "pnl" | "compliance" | "health"
  | "overview" | "payouts" | "gaps" | "lookup" | "runs" | "roadmap";

export type NavItem = { label: string; href: string; icon: IconName; soon?: boolean };
export type NavApp = {
  id: string;
  label: string;
  icon: IconName;
  href: string;
  /** Path prefixes that belong to this app. */
  match: string[];
  soon?: boolean;
  items: NavItem[];
};

export const APPS: NavApp[] = [
  {
    id: "recon",
    label: "Reconciliation",
    icon: "recon",
    href: "/recon",
    match: ["/recon"],
    items: [
      { label: "Overview", href: "/recon", icon: "overview" },
      { label: "Payouts", href: "/recon/payouts", icon: "payouts" },
      { label: "Gaps", href: "/recon/gaps", icon: "gaps" },
      { label: "Order lookup", href: "/recon/orders", icon: "lookup" },
      { label: "Run history", href: "/recon/runs", icon: "runs" },
    ],
  },
  {
    id: "roadmap",
    label: "Roadmap",
    icon: "roadmap",
    href: "/roadmap",
    match: ["/roadmap"],
    items: [{ label: "Roadmap", href: "/roadmap", icon: "roadmap" }],
  },
  { id: "receivables", label: "Receivables", icon: "receivables", href: "/receivables", match: ["/receivables"], soon: true, items: [] },
  { id: "cash", label: "Cash forecast", icon: "cash", href: "/cash", match: ["/cash"], soon: true, items: [] },
  { id: "margin", label: "Margin", icon: "margin", href: "/margin", match: ["/margin"], soon: true, items: [] },
  { id: "pnl", label: "P&L", icon: "pnl", href: "/pnl", match: ["/pnl"], soon: true, items: [] },
  { id: "compliance", label: "Compliance", icon: "compliance", href: "/compliance", match: ["/compliance"], soon: true, items: [] },
  { id: "health", label: "Data health", icon: "health", href: "/data-health", match: ["/data-health"], soon: true, items: [] },
];

export function activeApp(pathname: string, apps: NavApp[] = APPS) {
  return apps.find((a) => a.match.some((m) => pathname === m || pathname.startsWith(m + "/"))) ?? apps[0]!;
}
