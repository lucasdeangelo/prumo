import { Pencil } from "lucide-react";
import Link from "next/link";

import { openPlanning } from "@/app/(app)/plans/load";
import { SectionHeader } from "@/components/app/bits";
import { CalendarIcon, CameraIcon, PeopleIcon, PinIcon } from "@/components/app/icons";
import { ArrangeChecklist } from "@/components/app/checklist-arrange";
import { PlanningCover } from "@/components/app/planning-art";
import { ChecklistRows, emptyBox, GroupedItems, listBox } from "@/components/app/planning-bits";
import { coverPhoto } from "@/components/app/planning-cards";
import { DayAgenda, DaysSection, GoalStrip, GroupChips, GuestCounters, PlanningHeader, Strip } from "@/components/app/planning-detail";
import { BudgetCard, WhoPaid } from "@/components/app/planning-money";
import { ShareImageButton } from "@/components/app/share-image";
import { buttonVariants } from "@/components/ui/button";
import { goalsOverview } from "@/lib/application/couple-data";
import { linkableLists } from "@/lib/application/planning";
import { daysBetween } from "@/lib/domain/dates";
import { countdown, hourLabel, KIND_ONE, planningTotals, rangeShort } from "@/lib/domain/planning";

export const metadata = { title: "Planejamento · Prumo" };

const SHOWN = 6;

export default async function PlanningPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ grupo?: string }> }) {
  const [{ id }, { grupo }] = await Promise.all([params, searchParams]);
  const { user, ctx, planning, crew, today } = await openPlanning(id);
  const [goals, lists] = await Promise.all([
    planning.goal_id && ctx.household ? goalsOverview(ctx.household.id, today, planning.space === "nosso" ? {} : { ownerId: user.id }) : [],
    planning.shopping_list_id ? linkableLists(ctx, planning.space) : [],
  ]);
  const goal = goals.find((g) => g.id === planning.goal_id);
  const list = lists.find((l) => l.id === planning.shopping_list_id);
  const toBuy = list?.items.filter((i) => i.status === "todo").length ?? 0;

  const totals = planningTotals(planning.items, planning.stops);
  const trip = planning.kind === "trip";
  const oneDay = planning.starts_on === planning.ends_on && planning.stops.every((s) => s.day === planning.starts_on);
  const nights = daysBetween(planning.starts_on, planning.ends_on);
  const photos = planning.files.filter((f) => f.kind === "photo").length;
  const group = planning.items.some((i) => i.category === grupo) ? grupo! : null;
  // What is still to do comes first, so the short list here is the useful part of it.
  const items = planning.items.filter((i) => !group || i.category === group).sort((a, b) => Number(Boolean(a.done_at)) - Number(Boolean(b.done_at)));
  const shown = items.slice(0, SHOWN);
  const base = `/plans/${planning.id}`;
  const doneCount = planning.items.filter((i) => i.done_at).length;
  const when = `${rangeShort(planning.starts_on, planning.ends_on)}${trip && nights > 0 ? ` · ${nights} ${nights === 1 ? "noite" : "noites"}` : planning.start_time ? ` · ${hourLabel(planning.start_time)}` : ""}`;
  const metaRow = "flex items-start gap-2";
  const metaIcon = "mt-0.5 size-4 shrink-0";

  return (
    <div className="grid gap-5">
      <PlanningHeader planning={planning} edit={<Pencil aria-hidden="true" className="size-5" strokeWidth={1.8} />} />

      <div className="relative overflow-hidden rounded-2xl">
        <PlanningCover kind={planning.kind} photoId={coverPhoto(planning)?.id} tall={trip} />
        <Link href={`${base}/photos`} className="absolute bottom-2 right-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-medium text-foreground no-underline hover:text-foreground">
          <CameraIcon className="size-4" strokeWidth={1.8} />
          {photos === 0 ? "Adicionar fotos" : `${photos} ${photos === 1 ? "foto" : "fotos"}`}
        </Link>
      </div>

      <div className="grid gap-2">
        <h1 className="text-2xl font-medium leading-tight tracking-[-0.02em]">{planning.name}</h1>
        <div className="grid gap-1 text-[13px] text-muted-foreground">
          {planning.place || planning.note ? <p className={metaRow}><PinIcon className={metaIcon} strokeWidth={1.8} />{[planning.note, planning.place].filter(Boolean).join(" · ")}</p> : null}
          <p className={metaRow}><CalendarIcon className={metaIcon} strokeWidth={1.8} />{when}</p>
          {crew.length > 1 ? <p className={metaRow}><PeopleIcon className={metaIcon} strokeWidth={1.8} />{crew.map((c) => c.person.name).join(" e ")}</p> : null}
        </div>
        {planning.status === "done" ? <p className="text-[13px] font-medium text-primary">Concluído. Para mudar isso, abra Editar.</p> : null}
      </div>

      <BudgetCard totals={totals} budgetCents={planning.budget_cents} editHref={`${base}/edit`}>
        {trip ? null : <GuestCounters planning={planning} />}
        {goal ? <GoalStrip goal={goal} paidCents={totals.paidCents} committedCents={totals.committedCents} /> : null}
        {list ? (
          <Strip href={`/purchases/lists/${list.id}`} tone="list">
            Lista ligada: <b className="font-semibold">{list.name}</b> · {toBuy === 0 ? "nada faltando" : `${toBuy} ${toBuy === 1 ? "item faltando" : "itens faltando"}`}
          </Strip>
        ) : null}
      </BudgetCard>

      {oneDay && !trip ? <DayAgenda planning={planning} day={planning.starts_on} /> : <DaysSection planning={planning} />}

      <section id="checklist" className="grid gap-2">
        <SectionHeader title="Checklist" action={planning.items.length > 0 ? <span className="tabular text-[13px] text-muted-foreground">{doneCount} de {planning.items.length}</span> : undefined} />
        {trip ? <GroupChips planning={planning} active={group} base={base} /> : null}
        {items.length === 0 ? (
          <p className={emptyBox}>Nada no checklist ainda. Cada item pode ter prazo, valor, parcelas, links, fotos e quem cuida.</p>
        ) : (
          <ArrangeChecklist planningId={planning.id}>
            {trip ? <ChecklistRows planning={planning} items={shown} crew={crew} doneLast className={listBox} /> : <GroupedItems planning={planning} items={shown} crew={crew} doneLast />}
          </ArrangeChecklist>
        )}
        {planning.items.length > shown.length ? (
          <Link href={`${base}/checklist`} className="flex min-h-11 items-center justify-center text-[15px] font-medium text-primary no-underline">Ver os {planning.items.length} itens</Link>
        ) : null}
      </section>

      <WhoPaid totals={totals} crew={crew} />

      <div className="grid grid-cols-2 gap-2.5">
        <ShareImageButton
          label="Compartilhar"
          title={planning.name}
          lines={[
            `${KIND_ONE[planning.kind]} · ${countdown(planning.starts_on, planning.ends_on, today)}`,
            when,
            ...(planning.place ? [planning.place] : []),
            ...(planning.items.length > 0 ? [`Checklist: ${doneCount} de ${planning.items.length} prontos`] : []),
          ]}
        />
        <Link href={`${base}/items/new${group ? `?grupo=${encodeURIComponent(group)}` : ""}`} className={buttonVariants({ className: "px-4 no-underline hover:text-primary-foreground" })}>Adicionar item</Link>
      </div>
    </div>
  );
}
