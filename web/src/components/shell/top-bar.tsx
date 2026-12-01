import Link from "next/link";
import { Search } from "lucide-react";
import { BrandMark, Wordmark } from "@/components/brand";
import type { CurrentUser } from "@/lib/auth";
import { ProfileMenu } from "./profile-menu";
import { SidebarToggle } from "./sidebar-toggle";

export function Brand({ size = 20 }: { size?: number }) {
  return (
    <Link href="/recon" className="ds-focus flex items-center gap-2 rounded-ds-small" aria-label="SleepyHug Finance Control Tower home">
      <BrandMark size={28} className="sm:hidden" />
      <Wordmark size={size} className="hidden sm:inline-flex" />
      <span className="hidden rounded-ds-small bg-ds-background-neutral px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-ds-text-subtle sm:inline">
        Finance
      </span>
    </Link>
  );
}

/** Order search: goes to Order lookup. */
function OrderSearch() {
  return (
    <form action="/recon/orders" method="get" role="search" className="relative">
      <Search size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ds-icon-subtle" aria-hidden />
      <input
        name="q"
        placeholder="Find an order: OD… order ID or order item ID"
        aria-label="Find an order"
        className="ds-input h-9 pl-8"
      />
    </form>
  );
}

export function TopBar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-ds-border bg-ds-surface px-3 md:gap-3">
      <SidebarToggle />
      <div className="shrink-0 lg:w-[226px]">
        <Brand />
      </div>
      <div className="min-w-0 flex-1 md:max-w-xl">
        <OrderSearch />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <ProfileMenu user={{ fullName: user.fullName, email: user.email }} />
      </div>
    </header>
  );
}
