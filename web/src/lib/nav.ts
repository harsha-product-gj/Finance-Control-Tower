// Navigation model: apps in the left rail (one per control-tower module), each with its own module list.
// "soon" apps follow the roadmap and light up as each phase ships.

export type IconName =
  | "recon" | "receivables" | "cash" | "margin" | "pnl" | "compliance" | "health"
  | "overview" | "payouts" | "gaps" | "lookup" | "runs" | "roadmap" | "downloads" | "folder"
  | "total" | "tasks" | "invoices" | "po";

/** group: heading shown above the item in the sidebar when it changes (e.g. the channel). */
export type NavItem = { label: string; href: string; icon: IconName; soon?: boolean; group?: string };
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
    href: "/recon/overall",
    match: ["/recon"],
    items: [
      { label: "Total business", href: "/recon/overall", icon: "total", group: "All channels" },
      { label: "Overview", href: "/recon", icon: "overview", group: "Flipkart" },
      { label: "Payouts", href: "/recon/payouts", icon: "payouts", group: "Flipkart" },
      { label: "Gaps", href: "/recon/gaps", icon: "gaps", group: "Flipkart" },
      { label: "Order lookup", href: "/recon/orders", icon: "lookup", group: "Flipkart" },
      { label: "Run history", href: "/recon/runs", icon: "runs", group: "Flipkart" },
      { label: "Overview", href: "/recon/retailez", icon: "overview", group: "Amazon (RetailEZ)" },
      { label: "Tasks", href: "/recon/retailez/tasks", icon: "tasks", group: "Amazon (RetailEZ)" },
      { label: "Invoices", href: "/recon/retailez/invoices", icon: "invoices", group: "Amazon (RetailEZ)" },
      { label: "Payments", href: "/recon/retailez/payments", icon: "payouts", group: "Amazon (RetailEZ)" },
      { label: "PO stream", href: "/recon/retailez/pos", icon: "po", group: "Amazon (RetailEZ)" },
    ],
  },
  {
    id: "downloads",
    label: "Downloads",
    icon: "downloads",
    href: "/downloads",
    match: ["/downloads"],
    items: [
      { label: "All folders", href: "/downloads", icon: "downloads" },
      { label: "Reconciliation", href: "/downloads/recon", icon: "folder" },
      { label: "Receivables", href: "/downloads/receivables", icon: "folder" },
      { label: "Team tasks", href: "/downloads/tasks", icon: "folder" },
      { label: "Cash", href: "/downloads/cash", icon: "folder" },
      { label: "Margin", href: "/downloads/margin", icon: "folder" },
      { label: "P&L", href: "/downloads/pnl", icon: "folder" },
      { label: "CA pack", href: "/downloads/ca", icon: "folder" },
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
