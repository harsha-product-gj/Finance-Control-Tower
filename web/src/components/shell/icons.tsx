import {
  Activity, ArrowLeftRight, CalendarCheck, ChartPie, FileSearch, FolderDown, Folder, HandCoins, History, LayoutDashboard, Map, ReceiptIndianRupee,
  TrendingUp, TriangleAlert, Wallet, Sigma, ListChecks, FileText, Truck, type LucideProps,
} from "lucide-react";
import type { IconName } from "@/lib/nav";

const MAP: Record<IconName, React.ComponentType<LucideProps>> = {
  recon: ArrowLeftRight,
  receivables: HandCoins,
  cash: Wallet,
  margin: TrendingUp,
  pnl: ChartPie,
  compliance: CalendarCheck,
  health: Activity,
  overview: LayoutDashboard,
  payouts: ReceiptIndianRupee,
  gaps: TriangleAlert,
  lookup: FileSearch,
  runs: History,
  roadmap: Map,
  downloads: FolderDown,
  folder: Folder,
  total: Sigma,
  tasks: ListChecks,
  invoices: FileText,
  po: Truck,
};

export function NavIcon({ name, size = 16 }: { name: IconName; size?: number }) {
  const I = MAP[name];
  return <I size={size} strokeWidth={1.75} aria-hidden />;
}
