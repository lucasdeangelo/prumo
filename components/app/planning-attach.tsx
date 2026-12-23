// Links, photos and attachments of an item or of a stop.
import { X } from "lucide-react";

import { deleteFileAction, deleteLinkAction } from "@/app/(app)/plans/actions";
import { SectionHeader } from "@/components/app/bits";
import { ClipIcon, LinkIcon, PlusIcon } from "@/components/app/icons";
import { listBox, Photo } from "@/components/app/planning-bits";
import { LinkForm } from "@/components/app/planning-forms";
import { UploadChip } from "@/components/app/planning-upload";
import type { PlanningFile, PlanningLink } from "@/lib/application/planning";

export const summaryRow = "flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-medium text-primary [&::-webkit-details-marker]:hidden";

/** One tap and it is gone: for rows that take a few seconds to add again. */
export function RemoveButton({ action, id, label }: { action: (formData: FormData) => Promise<void>; id: string; label: string }) {
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-label={label} className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
        <X aria-hidden="true" className="size-4" strokeWidth={1.8} />
      </button>
    </form>
  );
}

/** "Adicionar X" row that opens its form in place. */
export function AddRow({ label, open, children }: { label: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="rounded-2xl border border-border bg-card">
      <summary className={summaryRow}><PlusIcon className="size-4" strokeWidth={1.8} />{label}</summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}

export function LinksSection({ links, itemId, stopId }: { links: PlanningLink[]; itemId?: string; stopId?: string }) {
  return (
    <section className="grid gap-2">
      <SectionHeader title="Links" />
      {links.length > 0 ? (
        <ul className={listBox}>
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-1 pr-1">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-foreground no-underline hover:text-foreground">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-subtle text-muted-foreground"><LinkIcon className="size-4" strokeWidth={1.8} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{l.title}</span>
                  {l.note ? <span className="block truncate text-[13px] text-muted-foreground">{l.note}</span> : null}
                </span>
                <span className="shrink-0 text-[13px] font-medium text-primary">Abrir ↗</span>
              </a>
              <RemoveButton action={deleteLinkAction} id={l.id} label={`Tirar o link ${l.title}`} />
            </li>
          ))}
        </ul>
      ) : null}
      <AddRow label="Adicionar link"><LinkForm itemId={itemId} stopId={stopId} /></AddRow>
    </section>
  );
}

/** Photos and attachments in one place: photos as tiles, files as chips. */
export function FilesSection({ planningId, files, itemId, stopId }: { planningId: string; files: PlanningFile[]; itemId?: string; stopId?: string }) {
  const photos = files.filter((f) => f.kind === "photo");
  const others = files.filter((f) => f.kind === "attachment");
  return (
    <section className="grid gap-2">
      <SectionHeader title="Fotos e anexos" />
      {photos.length > 0 ? <PhotoTiles photos={photos} /> : null}
      <div className="flex flex-wrap gap-2">
        {others.map((f) => (
          <span key={f.id} className="inline-flex min-h-11 max-w-full items-center rounded-full border border-border bg-card pl-3.5">
            <a href={`/plans/files/${f.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-foreground no-underline hover:text-foreground">
              <ClipIcon className="size-4 shrink-0" strokeWidth={1.8} />
              <span className="truncate">{f.name}</span>
            </a>
            <RemoveButton action={deleteFileAction} id={f.id} label={`Apagar ${f.name}`} />
          </span>
        ))}
        <UploadChip planningId={planningId} itemId={itemId} stopId={stopId} label="+ Anexar" />
      </div>
    </section>
  );
}

export function PhotoTiles({ photos }: { photos: PlanningFile[] }) {
  return (
    <ul className="grid grid-cols-3 gap-1.5">
      {photos.map((f) => (
        <li key={f.id} className="relative">
          <Photo file={f} className="aspect-square w-full rounded-[12px]" />
          <span className="absolute right-1 top-1 rounded-full bg-white/90"><RemoveButton action={deleteFileAction} id={f.id} label={`Apagar a foto ${f.name}`} /></span>
        </li>
      ))}
    </ul>
  );
}
