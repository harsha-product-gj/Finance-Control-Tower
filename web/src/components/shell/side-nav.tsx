"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { activeApp, APPS, type NavApp } from "@/lib/nav";
import { PoweredByIntellsys } from "@/components/intellsys";
import { NavIcon } from "./icons";

const isActive = (pathname: string, href: string, all: string[] = []) =>
  (pathname === href || pathname.startsWith(href + "/")) &&
  !all.some((o) => o !== href && o.startsWith(href + "/") && (pathname === o || pathname.startsWith(o + "/")));

/** 48px app rail (desktop). Roadmap modules that are not live yet are shown dimmed. */
export function AppRail({ apps = APPS }: { apps?: NavApp[] }) {
  const current = activeApp(usePathname(), apps);
  return (
    <nav aria-label="Modules" className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-ds-border bg-ds-surface pt-2 md:flex">
      {apps.map((a) => {
        const on = a.id === current.id;
        const cls = `grid h-10 w-10 place-items-center rounded-[3px] ${
          on ? "bg-ds-background-selected text-ds-icon-brand" : "text-ds-icon-subtle"
        }`;
        return a.soon ? (
          <span key={a.id} title={`${a.label} (coming soon)`} className={`${cls} cursor-not-allowed opacity-40`}>
            <NavIcon name={a.icon} size={20} />
          </span>
        ) : (
          <Link key={a.id} href={a.href} title={a.label} aria-current={on ? "page" : undefined}
            className={`${cls} ds-focus hover:bg-ds-background-neutral-subtle-hovered`}>
            <NavIcon name={a.icon} size={20} />
          </Link>
        );
      })}
      {/* Shown here only when the module sidebar (which carries the full footer) is hidden. */}
      <div className="sh-rail-mark mt-auto pb-2">
        <PoweredByIntellsys compact />
      </div>
    </nav>
  );
}

/**
 * Keep the chosen run and months when moving between recon screens.
 * Order lookup takes neither; run history compares every run, so it keeps only the months.
 */
function useScopedHref() {
  const sp = useSearchParams();
  return (href: string) => {
    // Run and months belong to the Flipkart screens; RetailEZ and the total view have their own.
    if (!href.startsWith("/recon") || href.startsWith("/recon/orders") || href.startsWith("/recon/retailez") || href.startsWith("/recon/overall")) return href;
    const keep = href.startsWith("/recon/runs") ? ["from", "to"] : ["run", "from", "to"];
    const q = new URLSearchParams();
    for (const k of keep) { const v = sp.get(k); if (v) q.set(k, v); }
    const qs = q.toString();
    return qs ? `${href}?${qs}` : href;
  };
}

/** Module list for the active app (desktop sidebar, mobile tab row). */
export function ModuleNav({ apps = APPS, variant }: { apps?: NavApp[]; variant: "sidebar" | "tabs" }) {
  const pathname = usePathname();
  const app = activeApp(pathname, apps);
  const hrefs = app.items.map((x) => x.href);
  const scoped = useScopedHref();

  if (variant === "tabs") {
    return (
      <nav aria-label={app.label} className="-mx-4 mb-4 flex gap-4 overflow-x-auto border-b border-ds-border px-4 md:-mx-6 md:px-6 lg:hidden">
        {app.items.filter((i) => !i.soon).map((i) => {
          const on = isActive(pathname, i.href, hrefs);
          return (
            <Link key={i.href} href={scoped(i.href)}
              className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 py-2 ${
                on ? "border-ds-border-selected font-medium text-ds-text-selected" : "border-transparent text-ds-text"
              }`}>
              <NavIcon name={i.icon} /> {i.label === "Overview" && i.group ? i.group : i.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label={app.label} className="sh-module-sidebar hidden w-56 shrink-0 flex-col border-r border-ds-border bg-ds-surface p-2 lg:flex">
      <p className="ds-heading-xxsmall px-2 pt-2 pb-2 text-ds-text-subtlest uppercase">{app.label}</p>
      <ul className="space-y-0.5">
        {app.items.map((i, n) => {
          const on = isActive(pathname, i.href, hrefs);
          const base = "relative flex h-8 items-center gap-2 rounded-ds-small px-2";
          const heading = i.group && i.group !== app.items[n - 1]?.group ? i.group : null;
          return (
            <li key={i.href}>
              {heading && <p className={`px-2 pb-1 text-xs text-ds-text-subtlest ${n > 0 ? "pt-3" : ""}`}>{heading}</p>}
              <Link href={scoped(i.href)} aria-current={on ? "page" : undefined}
                className={`${base} ds-focus ${
                  on
                    ? "bg-ds-background-selected text-ds-text-selected before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-0.5 before:rounded before:bg-ds-border-selected"
                    : "text-ds-text-subtle hover:bg-ds-background-neutral-subtle-hovered"
                }`}>
                <NavIcon name={i.icon} /> {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto border-t border-ds-border">
        <PoweredByIntellsys />
      </div>
    </nav>
  );
}

/** Mobile: the rail becomes a bottom tab bar (live modules only). */
export function BottomTabs({ apps = APPS }: { apps?: NavApp[] }) {
  const current = activeApp(usePathname(), apps);
  return (
    <nav aria-label="Modules" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ds-border bg-ds-surface md:hidden">
      {apps.filter((a) => !a.soon).map((a) => {
        const on = a.id === current.id;
        return (
          <Link key={a.id} href={a.href}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${on ? "text-ds-text-selected" : "text-ds-text-subtle"}`}>
            <NavIcon name={a.icon} size={20} />
            {a.label}
          </Link>
        );
      })}
    </nav>
  );
}
