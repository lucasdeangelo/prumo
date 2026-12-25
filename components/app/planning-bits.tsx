// Pieces shared by the screens of Planejamentos.
import Link from "next/link";

import { chooseQuoteAction, toggleItemAction, toggleStopAction } from "@/app/(app)/plans/actions";
import { ArrangeList } from "@/components/app/checklist-arrange";
import { Avatar, CoupleAvatars, type Person } from "@/components/app/couple";
import { PinIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { TapCheck, TapForm, TapOption } from "@/components/app/tap";
import type { PlanningFile, PlanningFull, PlanningItem } from "@/lib/application/planning";
import type { Ctx, Space } from "@/lib/application/purchases";
import { formatDayShort } from "@/lib/domain/dates";
import { itemCost, mapSearchUrl, weekday } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

export const listBox = "divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card";
export const emptyBox = "rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground";
export const cardBox = "rounded-2xl border border-border bg-card p-[18px]";
export const textLink = "inline-flex min-h-11 items-center text-sm font-medium text-primary";

/** Who takes part: both in Nosso (the blue person first), only the owner in Meu. */
export type Crew = { userId: string; person: Person }[];

export function crewOf(ctx: Ctx, space: Space): Crew {
  const house = ctx.household;
  if (!house) return [];
  const pair = space === "nosso" && house.partner ? (house.me.color === "blue" ? [house.me, house.partner] : [house.partner, house.me]) : [house.me];
  return pair.map((m) => ({ userId: m.userId, person: m }));
}

/** Avatar of the responsible, or both of them when nobody in particular is. Nothing in Meu. */
export function Responsible({ crew, id, size = 24 }: { crew: Crew; id: string | null; size?: number }) {
  if (crew.length < 2) return null;
  const one = crew.find((c) => c.userId === id);
  return one ? (
    <span title={`${one.person.name} cuida`}>
      <span className="sr-only">{one.person.name} cuida</span>
      <Avatar person={one.person} size={size} />
    </span>
  ) : (
    <CoupleAvatars people={crew.map((c) => c.person)} size={size} />
  );
}

/** "≈" in front of anything that is still an estimate. */
export function Cost({ cents, estimated, className }: { cents: number | null; estimated?: boolean; className?: string }) {
  if (cents === null) return <span className={cn("text-muted-foreground", className)}>—</span>;
  return (
    <span className={cn("tabular whitespace-nowrap font-medium", className)}>
      {estimated ? <><span aria-hidden="true">≈ </span><span className="sr-only">estimado </span></> : null}
      <Money cents={cents} />
    </span>
  );
}

export function CheckButton({ of, id, done, label }: { of: "item" | "stop"; id: string; done: boolean; label: string }) {
  return (
    <TapCheck
      action={of === "item" ? toggleItemAction : toggleStopAction}
      fields={{ id }}
      name="done"
      on={done}
      labels={[`Marcar como feito: ${label}`, `Desmarcar: ${label}`]}
      className="-my-2.5 -ml-2.5 shrink-0 group-data-[arranging]/arrange:hidden"
    />
  );
}

/** For the title next to a CheckButton, in a row with the class group/row: it reacts on the tap. */
export const DONE_TITLE = "group-has-[[data-check][aria-pressed=true]]/row:text-[#6b6f68] group-has-[[data-check][aria-pressed=true]]/row:line-through";

/** "sex 12" tile of a day. */
export function DayTile({ date, active, className }: { date: string; active?: boolean; className?: string }) {
  return (
    <span className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-[12px]", active ? "bg-primary text-primary-foreground" : "bg-subtle", className)}>
      <span className={cn("text-[11px] leading-none", active ? "text-[#cfe0d8]" : "text-muted-foreground")}>{weekday(date)}</span>
      <span className="tabular mt-1 text-[16px] font-medium leading-none">{Number(date.slice(8, 10))}</span>
    </span>
  );
}

export function AddressBox({ address, note }: { address: string; note?: string | null }) {
  return (
    <a href={mapSearchUrl(address)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2.5 rounded-[10px] bg-subtle px-3 py-2 text-foreground no-underline hover:text-foreground">
      <PinIcon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
      <span className="min-w-0 flex-1 text-[13px]">
        <span className="block break-words">{address}</span>
        {note ? <span className="block text-[12px] text-muted-foreground">{note}</span> : null}
      </span>
      <span className="shrink-0 text-[12px] font-medium text-primary">Mapa ↗</span>
    </a>
  );
}

export function Photo({ file, className }: { file: Pick<PlanningFile, "id" | "name">; className?: string }) {
  return (
    <a href={`/plans/files/${file.id}`} target="_blank" rel="noopener noreferrer" className={cn("block shrink-0 overflow-hidden bg-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private file, served only to who can see it */}
      <img src={`/plans/files/${file.id}`} alt={file.name} loading="lazy" className="block size-full object-cover" />
    </a>
  );
}

/** "2ª parcela 05/12", "até 06/12", "3 orçamentos", "2 links": what is worth knowing at a glance. */
function itemMeta(item: PlanningItem, counts: { links: number; attachments: number }): string[] {
  const next = item.payments.find((p) => !p.paid_on);
  const many = (n: number, one: string, more: string) => (n === 0 ? null : `${n} ${n === 1 ? one : more}`);
  return [
    item.address,
    next ? `${next.label}${next.due_on ? ` ${formatDayShort(next.due_on)}` : ""}` : null,
    !item.done_at && !next && item.due_on ? `até ${formatDayShort(item.due_on)}` : null,
    many(item.quotes.length, "orçamento", "orçamentos"),
    many(counts.links, "link", "links"),
    many(counts.attachments, "anexo", "anexos"),
    item.note?.split("\n")[0] ?? null,
  ].filter((v): v is string => Boolean(v));
}

/** What a checklist row shows. The row itself, which can be dragged, comes from ArrangeList. */
function ItemContent({ planning, item, crew }: { planning: PlanningFull; item: PlanningItem; crew: Crew }) {
  const files = planning.files.filter((f) => f.item_id === item.id);
  const photos = files.filter((f) => f.kind === "photo");
  const meta = itemMeta(item, { links: planning.links.filter((l) => l.item_id === item.id).length, attachments: files.length - photos.length });
  const cost = itemCost(item);
  const done = Boolean(item.done_at);
  return (
    <>
      <div className="flex items-center gap-2">
        <CheckButton of="item" id={item.id} done={done} label={item.title} />
        <Link href={`/plans/${planning.id}/items/${item.id}`} className="flex min-h-9 min-w-0 flex-1 items-center gap-2.5 text-foreground no-underline hover:text-foreground">
          <span className="min-w-0 flex-1">
            <span className={cn("block text-[15px] font-medium leading-snug", DONE_TITLE)}>{item.title}</span>
            {meta.length > 0 ? <span className="line-clamp-2 text-[13px] text-muted-foreground">{meta.join(" · ")}</span> : null}
          </span>
          <Cost cents={cost.cents} estimated={cost.estimated} className="text-[14px] group-data-[arranging]/arrange:hidden" />
        </Link>
        <span className="contents group-data-[arranging]/arrange:hidden"><Responsible crew={crew} id={item.responsible_id} /></span>
      </div>
      {photos.length > 0 ? (
        <div className="mt-2 flex gap-1.5 pl-9">
          {photos.slice(0, 4).map((f) => <Photo key={f.id} file={f} className="size-11 rounded-[8px]" />)}
        </div>
      ) : null}
      {!done && item.quotes.length > 0 ? (
        <TapForm action={chooseQuoteAction} fields={{ item: item.id }} className="mt-2 flex flex-wrap gap-1.5 pl-9">
          {item.quotes.map((q) => (
            <TapOption key={q.id} name="quote" value={q.id} clears current={item.quotes.find((c) => c.chosen)?.id ?? ""} className="min-h-9 rounded-full border px-3 text-[12px] font-medium" on="border-foreground bg-foreground text-background" off="border-border bg-card hover:border-foreground">
              <Money cents={q.amount_cents} /> · {q.supplier}
            </TapOption>
          ))}
        </TapForm>
      ) : null}
    </>
  );
}

/**
 * Rows of the checklist, inside an ArrangeChecklist: holding one lets it be dragged or deleted.
 * `doneLast`: the screen shows what is done at the end, so an item only moves among its equals.
 */
export function ChecklistRows({ planning, items, crew, doneLast, className }: { planning: PlanningFull; items: PlanningItem[]; crew: Crew; doneLast?: boolean; className?: string }) {
  return (
    <ArrangeList
      className={className}
      rows={items.map((item) => ({ id: item.id, title: item.title, zone: doneLast && item.done_at ? "done" : "", node: <ItemContent planning={planning} item={item} crew={crew} /> }))}
    />
  );
}

/** Checklist groups in the order they first appear. */
export function groupItems<T extends { category: string }>(items: T[]): Array<{ category: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups].map(([category, list]) => ({ category, items: list }));
}

export function GroupedItems({ planning, items, crew, doneLast }: { planning: PlanningFull; items: PlanningItem[]; crew: Crew; doneLast?: boolean }) {
  return (
    <div className={listBox}>
      {groupItems(items).map((g) => {
        const all = planning.items.filter((i) => i.category === g.category);
        return (
          <section key={g.category} aria-label={g.category}>
            <h3 className="bg-[#fafaf8] px-4 pb-1.5 pt-2.5 text-[12px] font-semibold text-muted-foreground">
              {g.category} · {all.filter((i) => i.done_at).length} de {all.length}
            </h3>
            <ChecklistRows planning={planning} items={g.items} crew={crew} doneLast={doneLast} className="divide-y divide-border" />
          </section>
        );
      })}
    </div>
  );
}
