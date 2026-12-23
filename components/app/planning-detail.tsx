// Sections of a planning's own screen: header, schedule, checklist chips, strips.
import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { IconLink, SectionHeader } from "@/components/app/bits";
import { ChevronRightIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { KindTag } from "@/components/app/planning-art";
import { Cost, DayTile, emptyBox, groupItems, listBox, textLink } from "@/components/app/planning-bits";
import type { PlanningFull, PlanningStop } from "@/lib/application/planning";
import { daysList, guestCounts, hourLabel, planningDays, timeLabel } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

/** Back arrow, a tag saying where this is, and one action on the right. */
export function TagHeader({ back, tag, action }: { back: string; tag: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-3">
      <Link href={back} aria-label="Voltar" className="-ml-3 flex size-11 items-center justify-center rounded-full text-foreground hover:bg-muted hover:text-foreground">
        <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.8} />
      </Link>
      <span className="min-w-0 truncate">{tag}</span>
      {action ?? <span className="w-8" />}
    </header>
  );
}

export function PlanningHeader({ planning, edit }: { planning: PlanningFull; edit: React.ReactNode }) {
  return (
    <TagHeader
      back="/plans"
      tag={<KindTag kind={planning.kind} suffix={planning.space === "nosso" ? "Nosso" : "Meu"} />}
      action={<IconLink href={`/plans/${planning.id}/edit`} label="Editar planejamento">{edit}</IconLink>}
    />
  );
}

export const stopsCost = (stops: PlanningStop[]) => ({
  cents: stops.some((s) => s.cost_cents) ? stops.reduce((sum, s) => sum + (s.cost_cents ?? 0), 0) : null,
  estimated: stops.some((s) => s.cost_cents && s.estimated),
});

/** The days that have something planned, and which ones are still empty. */
export function DaysSection({ planning }: { planning: PlanningFull }) {
  const days = planningDays(planning.starts_on, planning.ends_on, planning.stops.map((s) => s.day));
  const infoOf = (day: string) => planning.days.find((d) => d.day === day);
  const filled = days.filter((day) => infoOf(day)?.title || planning.stops.some((s) => s.day === day));
  const empty = days.filter((day) => !filled.includes(day));
  return (
    <section className="grid gap-1.5">
      <SectionHeader title="Roteiros" action={<Link href={`/plans/${planning.id}/day/${empty[0] ?? days[0]}`} className={textLink}>{empty.length > 0 ? "Novo dia" : "Ver dias"}</Link>} />
      {filled.length > 0 ? (
        <ul className={listBox}>
          {filled.map((day) => {
            const stops = planning.stops.filter((s) => s.day === day);
            const info = infoOf(day);
            const timed = stops.filter((s) => s.at_time).slice(0, 2).map((s) => `${(s.category ?? s.title).toLowerCase()} ${timeLabel(s.at_time)}`);
            const meta = [stops.length === 0 ? "sem paradas" : `${stops.length} ${stops.length === 1 ? "parada" : "paradas"}`, ...(info?.note ? [info.note] : timed)].join(" · ");
            const cost = stopsCost(stops);
            return (
              <li key={day}>
                <Link href={`/plans/${planning.id}/day/${day}`} className="flex min-h-14 items-center gap-3 px-4 py-3 text-foreground no-underline hover:bg-[#fafaf8] hover:text-foreground">
                  <DayTile date={day} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{info?.title ?? stops[0]?.title}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">{meta}</span>
                  </span>
                  {cost.cents === null ? null : <Cost cents={cost.cents} estimated={cost.estimated} className="text-[14px]" />}
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className={emptyBox}>Monte cada dia com horários, endereços, links e custo. Comece por “Novo dia”.</p>}
      {filled.length > 0 && empty.length > 0 ? (
        <p className="px-1 text-[13px] text-muted-foreground">{empty.length} {empty.length === 1 ? "dia" : "dias"} ainda sem roteiro{empty.length <= 7 ? `: ${daysList(empty)}` : ""}.</p>
      ) : null}
    </section>
  );
}

/** The schedule of something that happens in one day: hours down the left. */
export function DayAgenda({ planning, day }: { planning: PlanningFull; day: string }) {
  const stops = planning.stops.filter((s) => s.day === day);
  return (
    <section className="grid gap-1.5">
      <SectionHeader title="Roteiro do dia" action={<Link href={`/plans/${planning.id}/day/${day}`} className={textLink}>{stops.length > 0 ? "Editar" : "Montar"}</Link>} />
      {stops.length > 0 ? (
        <ul className={listBox}>
          {stops.map((s) => {
            const detail = s.note ?? s.reservation ?? s.address ?? s.category;
            return (
              <li key={s.id} className="flex items-start gap-3 px-4 py-3">
                <span className="tabular w-12 shrink-0 text-[14px] font-medium">{s.at_time ? hourLabel(s.at_time) : "—"}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[15px] font-medium leading-snug", s.done_at && "text-[#6b6f68] line-through")}>{s.title}</span>
                  {detail ? <span className="line-clamp-2 text-[13px] text-muted-foreground">{detail}</span> : null}
                </span>
                {s.cost_cents ? <Cost cents={s.cost_cents} estimated={s.estimated} className="text-[14px]" /> : null}
              </li>
            );
          })}
        </ul>
      ) : <p className={emptyBox}>Ainda sem horários. Monte a ordem do dia, da arrumação ao fim.</p>}
    </section>
  );
}

/** "Tudo / Reservas · 4 / Mala · 11": narrows the checklist to one group. */
export function GroupChips({ planning, active, base }: { planning: PlanningFull; active: string | null; base: string }) {
  const groups = groupItems(planning.items);
  if (groups.length < 2) return null;
  const chips = [{ key: null as string | null, label: "Tudo" }, ...groups.map((g) => ({ key: g.category as string | null, label: `${g.category} · ${g.items.length}` }))];
  return (
    <nav aria-label="Grupos do checklist" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {chips.map((c) => (
        <Link
          key={c.key ?? ""}
          href={c.key ? `${base}?grupo=${encodeURIComponent(c.key)}` : base}
          scroll={false}
          aria-current={c.key === active ? "true" : undefined}
          className={cn("inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[13px] font-medium no-underline", c.key === active ? "border-foreground bg-foreground text-background hover:text-background" : "border-border bg-card text-foreground hover:text-foreground")}
        >
          {c.label}
        </Link>
      ))}
    </nav>
  );
}

/** Guests, confirmed, silent and not coming: opens the guest list. */
export function GuestCounters({ planning }: { planning: PlanningFull }) {
  const counts = guestCounts(planning.guests);
  const cells: Array<[string, number, string]> = [["convidados", counts.total, ""], ["confirmados", counts.yes, "text-success"], ["sem resposta", counts.pending, ""], ["não vêm", counts.no, ""]];
  return (
    <Link href={`/plans/${planning.id}/guests`} className="block rounded-[12px] bg-subtle text-foreground no-underline hover:text-foreground">
      {counts.total === 0 ? (
        <span className="flex min-h-12 items-center justify-between gap-3 px-3.5 text-[14px]">Lista de convidados <span className="font-medium text-primary">Montar</span></span>
      ) : (
        <span className="grid grid-cols-4 gap-1 px-2 py-2.5 text-center">
          {cells.map(([label, value, tone]) => (
            <span key={label} className="block">
              <span className={cn("tabular block text-[17px] font-medium", tone)}>{value}</span>
              <span className="block text-[11px] leading-tight text-muted-foreground">{label}</span>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

/** Coloured strip inside the budget card: the goal, or the list that goes with it. */
export function Strip({ href, tone, children }: { href: string; tone: "goal" | "list"; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn("flex min-h-11 items-center gap-2 rounded-[10px] px-3 py-2 text-[13px] no-underline", tone === "goal" ? "bg-secondary text-secondary-foreground hover:text-secondary-foreground" : "bg-[#f3eef8] text-[#3b2f5a] hover:text-[#3b2f5a]")}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon className="size-4 shrink-0" />
    </Link>
  );
}

/** What the goal has saved, set against what was paid and committed. */
export function GoalStrip({ goal, paidCents, committedCents }: { goal: { id: string; name: string; savedCents: number }; paidCents: number; committedCents: number }) {
  const covers = (cents: number) => cents > 0 && goal.savedCents >= cents;
  return (
    <Strip href={`/couple/goals/${goal.id}`} tone="goal">
      Meta <b className="font-semibold">{goal.name}</b> · <Money cents={goal.savedCents} /> guardados
      {covers(committedCents) ? ", já cobrem tudo" : covers(paidCents) ? ", já cobrem o que foi pago" : ""}
    </Strip>
  );
}
