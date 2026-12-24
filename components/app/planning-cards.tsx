
import { SegmentBar } from "@/components/app/couple";
import { Money } from "@/components/app/money";
import { WarmLink } from "@/components/app/pick-link";
import { KIND_TINT, KindTag, PlanningCover } from "@/components/app/planning-art";
import { Responsible, type Crew } from "@/components/app/planning-bits";
import type { PlanningFull } from "@/lib/application/planning";
import { formatMonthShort, monthOf } from "@/lib/domain/dates";
import { countdown, dueSoon, guestCounts, KIND_ONE, planningTotals, rangeLong, rangeShort } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

/** The photo of the planning itself, latest first; undefined keeps the drawing of its kind. */
export function coverPhoto(planning: PlanningFull) {
  return planning.files.filter((f) => f.kind === "photo" && !f.item_id && !f.stop_id).at(-1);
}

function progress(planning: PlanningFull) {
  return { done: planning.items.filter((i) => i.done_at).length, total: planning.items.length };
}

export function NextUp({ planning, today }: { planning: PlanningFull; today: string }) {
  const totals = planningTotals(planning.items, planning.stops);
  const { done, total } = progress(planning);
  const pending = dueSoon(planning.items, today).length;
  const stats: Array<[string, React.ReactNode]> = [
    ["Checklist", `${done} de ${total}`],
    ["Já pago", <Money key="paid" cents={totals.paidCents} />],
    ["Pendente esta semana", pending === 0 ? "Nada" : `${pending} ${pending === 1 ? "item" : "itens"}`],
  ];
  return (
    <WarmLink href={`/plans/${planning.id}`} className="block rounded-2xl bg-primary p-5 text-primary-foreground no-underline hover:bg-primary-press hover:text-primary-foreground">
      <p className="label-mono text-[#cfe0d8]">Próximo · {countdown(planning.starts_on, planning.ends_on, today)}</p>
      <p className="mt-1.5 text-2xl font-medium leading-tight tracking-[-0.02em]">{planning.name}, {rangeLong(planning.starts_on, planning.ends_on)}</p>
      <dl className="mt-4 grid grid-cols-3 divide-x divide-white/20">
        {stats.map(([label, value], i) => (
          <div key={label} className={cn("flex flex-col justify-between gap-1", i > 0 && "pl-3", i < 2 && "pr-2")}>
            <dt className="text-[12px] leading-tight text-[#cfe0d8]">{label}</dt>
            <dd className="tabular text-[15px] font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </WarmLink>
  );
}

export function PlanningCard({ planning, crew, goalName }: { planning: PlanningFull; crew: Crew; goalName?: string }) {
  const totals = planningTotals(planning.items, planning.stops);
  const { done, total } = progress(planning);
  const guests = guestCounts(planning.guests).total;
  const days = new Set(planning.stops.map((s) => s.day)).size;
  const trip = planning.kind === "trip";
  const photo = coverPhoto(planning);
  // An event is the compact card: a calendar tile instead of the cover.
  const compact = planning.kind === "event" && !photo;
  const meta = [
    compact ? KIND_ONE.event : null,
    rangeShort(planning.starts_on, planning.ends_on),
    trip ? null : planning.place,
    trip ? null : planning.note,
    trip && days > 0 ? `${days} ${days === 1 ? "roteiro" : "roteiros"}` : null,
    guests > 0 ? `${guests} ${guests === 1 ? "convidado" : "convidados"}` : null,
    goalName ? `meta ${goalName}` : null,
  ].filter(Boolean).join(" · ");
  const title = trip && planning.place && !planning.name.toLowerCase().includes(planning.place.toLowerCase()) ? `${planning.name} · ${planning.place}` : planning.name;
  const text = (
    <span className="block min-w-0 flex-1">
      <span className="block text-[16px] font-medium leading-snug">{title}</span>
      <span className="block text-[13px] text-muted-foreground">{meta}</span>
    </span>
  );

  return (
    <WarmLink href={`/plans/${planning.id}`} className="block overflow-hidden rounded-2xl border border-border bg-card text-foreground no-underline hover:border-[#c9ccc6] hover:text-foreground">
      {compact ? null : <PlanningCover kind={planning.kind} photoId={photo?.id} />}
      <div className="grid gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          {compact ? (
            <span className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-[12px]", KIND_TINT.event)}>
              <span className="text-[11px] leading-none">{formatMonthShort(monthOf(planning.starts_on)).slice(0, 3).toLowerCase()}</span>
              <span className="tabular mt-1 text-[16px] font-medium leading-none">{Number(planning.starts_on.slice(8, 10))}</span>
            </span>
          ) : <KindTag kind={planning.kind} />}
          {compact ? text : null}
          <Responsible crew={crew} id={null} />
        </div>
        {compact ? null : text}
        <SegmentBar
          total={planning.budget_cents ?? Math.max(1, totals.committedCents)}
          label={planning.budget_cents ? "Comprometido do orçamento" : "Comprometido"}
          segments={[{ value: totals.committedCents, color: "var(--primary)" }]}
          overColor="var(--danger)"
        />
        <div className="tabular flex justify-between gap-3 text-[13px] text-muted-foreground">
          <span><Money cents={totals.committedCents} />{planning.budget_cents ? <> de <Money cents={planning.budget_cents} /></> : null}</span>
          <span className="shrink-0">{total > 0 ? `${done} de ${total} itens` : "sem checklist"}</span>
        </div>
      </div>
    </WarmLink>
  );
}
