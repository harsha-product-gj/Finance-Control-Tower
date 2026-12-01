import Link from "next/link";
import { FolderLock, FolderOpen } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { FOLDERS, canOpen, countBatches } from "@/lib/downloads";
import { ROLE_LABEL } from "@/lib/roles";
import { Card, PageHeader } from "@/components/ui";

export default async function DownloadsPage() {
  const user = await requireUser();
  const open = FOLDERS.filter((f) => canOpen(f, user.role));
  const counts = Object.fromEntries(await Promise.all(open.map(async (f) => [f.id, await countBatches(f)] as const)));

  return (
    <>
      <PageHeader title="Downloads"
        description={<>Excel workings for every module, to review offline or share with the CA. You are signed in as <b className="font-semibold text-ds-text">{ROLE_LABEL[user.role]}</b>.</>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {FOLDERS.map((f) => {
          const ok = canOpen(f, user.role);
          const c = counts[f.id] as Record<string, number> | undefined;
          const total = c ? Object.values(c).reduce((a, b) => a + b, 0) : 0;
          const body = (
            <Card className={`h-full p-4 ${ok ? "transition-colors hover:border-ds-border-bold" : "opacity-70"}`}>
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 ${ok ? "text-ds-icon-brand" : "text-ds-icon-subtlest"}`}>{ok ? <FolderOpen size={22} /> : <FolderLock size={22} />}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <h2 className="ds-heading-small">{f.label}</h2>
                    <span className="ml-auto text-xs whitespace-nowrap text-ds-text-subtlest">{f.phase}</span>
                  </div>
                  <p className="mt-1 text-sm text-ds-text-subtle">{f.about}</p>
                  {ok ? (
                    <ul className="mt-3 space-y-1 text-sm">
                      {f.subs.map((s) => (
                        <li key={s.id} className="flex justify-between gap-2">
                          <span>{s.label}</span>
                          <span className={c?.[s.id] ? "text-ds-text" : "text-ds-text-subtlest"}>{c?.[s.id] ? `${c[s.id]} ${c[s.id] === 1 ? "set" : "sets"}` : "Not yet"}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ds-text-subtlest">For {f.roles.map((r) => ROLE_LABEL[r]).join(", ")}</p>
                  )}
                  {ok && total === 0 && <p className="mt-3 text-xs text-ds-text-subtlest">Fills when {f.phase.toLowerCase()} ships.</p>}
                </div>
              </div>
            </Card>
          );
          return ok ? <Link key={f.id} href={`/downloads/${f.id}`} className="ds-focus rounded-ds-large">{body}</Link> : <div key={f.id}>{body}</div>;
        })}
      </div>
    </>
  );
}
