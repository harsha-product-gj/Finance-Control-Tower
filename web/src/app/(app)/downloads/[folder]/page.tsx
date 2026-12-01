import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, FileSpreadsheet, FolderLock, Inbox } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { canOpen, folderById, listBatches } from "@/lib/downloads";
import { ROLE_LABEL } from "@/lib/roles";
import { fmtDateTime } from "@/lib/format";
import { buttonClass, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";

const fmtSize = (b?: number) => (b == null ? "" : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export default async function FolderPage({ params, searchParams }: PageProps<"/downloads/[folder]">) {
  const user = await requireUser();
  const { folder: id } = await params;
  const folder = folderById(id);
  if (!folder) notFound();
  const back = <Link href="/downloads" className="mb-3 inline-flex items-center gap-1 text-sm text-ds-link hover:underline"><ChevronLeft size={14} />All folders</Link>;

  if (!canOpen(folder, user.role)) {
    return (<>{back}<Card><EmptyState icon={<FolderLock size={32} />} title={`${folder.label} is restricted`}>
      Open to {folder.roles.map((r) => ROLE_LABEL[r]).join(", ")}. Ask Harsha if you need access.</EmptyState></Card></>);
  }

  const sp = await searchParams;
  const subId = typeof sp.sub === "string" && folder.subs.some((s) => s.id === sp.sub) ? sp.sub : folder.subs[0]!.id;
  const sub = folder.subs.find((s) => s.id === subId)!;
  const batches = await listBatches(folder.id, sub.id);

  return (
    <>
      {back}
      <PageHeader title={folder.label} description={folder.about} />
      {folder.subs.length > 1 && (
        <div role="tablist" className="mb-4 flex gap-1 border-b border-ds-border">
          {folder.subs.map((s) => (
            <Link key={s.id} role="tab" aria-selected={s.id === subId} href={`/downloads/${folder.id}?sub=${s.id}`}
              className={`ds-focus -mb-px border-b-2 px-3 py-2 text-sm ${s.id === subId ? "border-ds-border-selected font-semibold text-ds-text-selected" : "border-transparent text-ds-text-subtle hover:text-ds-text"}`}>
              {s.label}
            </Link>
          ))}
        </div>
      )}
      {batches.length === 0 ? (
        <Card><EmptyState icon={<Inbox size={32} />} title={`No ${sub.label} files yet`}>They appear here when {folder.phase.toLowerCase()} ships.</EmptyState></Card>
      ) : (
        <div className="space-y-4">
          {batches.map((b, i) => (
            <Card key={b.path}>
              <CardHeader title={b.title} actions={<span className="text-xs text-ds-text-subtlest">Added {fmtDateTime(b.createdAt)}</span>}>
                {i === 0 && <span className="text-xs text-ds-text-subtlest">latest</span>}
              </CardHeader>
              {(b.period || b.note) && (
                <p className="px-4 pt-3 text-sm text-ds-text-subtle">{b.period}{b.period && b.note && " · "}{b.note}</p>
              )}
              <ul className="divide-y divide-ds-border">
                {b.files.map((f) => (
                  <li key={f.name} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <FileSpreadsheet size={20} className="shrink-0 text-ds-icon-success" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{f.title}</p>
                      {f.description && <p className="text-sm text-ds-text-subtle">{f.description}</p>}
                      <p className="truncate text-xs text-ds-text-subtlest">{f.name} · {fmtSize(f.size)}</p>
                    </div>
                    <a href={`/downloads-file?path=${encodeURIComponent(`${b.path}/${f.name}`)}`} className={buttonClass("default", "gap-1.5")}>
                      <Download size={14} aria-hidden />Download
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
