import Link from "next/link";

import { IconLink, PageHeader, SectionHeader } from "@/components/app/bits";
import { SpaceSwitcher } from "@/components/app/couple";
import { HideValuesToggle } from "@/components/app/hide-values";
import { PlusIcon } from "@/components/app/icons";
import { PickLink } from "@/components/app/pick-link";
import { KindIcon } from "@/components/app/planning-art";
import { CheckButton, Cost, crewOf, DONE_TITLE, listBox, Responsible } from "@/components/app/planning-bits";
import { NextUp, PlanningCard } from "@/components/app/planning-cards";
import { goalsOverview } from "@/lib/application/couple-data";
import { loadPlannings } from "@/lib/application/planning";
import { purchaseCtx } from "@/lib/application/purchases";
import { requireUser } from "@/lib/auth/session";
import { formatDayShort, todayIn } from "@/lib/domain/dates";
import { dueSoon, isPast, itemCost, KIND_MANY, PLANNING_KINDS, type PlanningKind } from "@/lib/domain/planning";
import { currentSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata = { title: "Planejamentos · Prumo" };

type Filter = PlanningKind | "done" | null;

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const today = todayIn();
  const household = ctx.household;
  const partner = household?.partner ?? null;
  const plannings = await loadPlannings(ctx);
  const goals = household && plannings.some((p) => p.goal_id) ? await goalsOverview(household.id, today, ctx.space === "nosso" ? {} : { ownerId: user.id }) : [];

  const open = plannings.filter((p) => !isPast(p, today));
  const past = plannings.filter((p) => isPast(p, today)).reverse();
  const filter: Filter = tipo === "concluidos" ? "done" : (PLANNING_KINDS.find((k) => k === tipo) ?? null);
  const shown = filter === "done" ? past : filter ? open.filter((p) => p.kind === filter) : open;
  const crew = crewOf(ctx, ctx.space);
  const week = open.flatMap((planning) => dueSoon(planning.items, today).map((entry) => ({ planning, ...entry }))).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const chips: Array<{ key: string; label: string; count: number; active: boolean }> = [
    { key: "", label: "Todos", count: open.length, active: filter === null },
    ...PLANNING_KINDS.map((k) => ({ key: k as string, label: KIND_MANY[k], count: open.filter((p) => p.kind === k).length, active: filter === k })),
    { key: "concluidos", label: "Concluídos", count: past.length, active: filter === "done" },
  ];

  return (
    <div className="grid gap-5">
      {partner && household ? <SpaceSwitcher space={ctx.space} me={household.me} partner={partner} returnTo="/plans" /> : null}
      <PageHeader
        title="Planejamentos"
        subtitle={ctx.space === "nosso" ? "Viagens, eventos e festas do casal" : "Suas viagens, eventos e festas"}
        action={<div className="flex items-center gap-1"><HideValuesToggle /><IconLink href="/plans/new" label="Novo planejamento" tone="tint"><PlusIcon className="size-5" strokeWidth={1.8} /></IconLink></div>}
      />

      {open[0] && filter !== "done" ? <NextUp planning={open[0]} today={today} /> : null}

      {plannings.length > 0 ? (
        <nav aria-label="Filtrar planejamentos" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {chips.filter((c) => c.count > 0 || c.key === "" || c.active).map((c) => (
            <PickLink
              key={c.key}
              group="plans"
              active={c.active}
              href={c.key ? `/plans?tipo=${c.key}` : "/plans"}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[13px] font-medium no-underline"
              on="border-foreground bg-foreground text-background hover:text-background"
              off="border-border bg-card text-foreground hover:text-foreground"
            >
              {c.label} · {c.count}
            </PickLink>
          ))}
        </nav>
      ) : null}

      {shown.length > 0 ? (
        <div className="grid gap-3">
          {shown.map((p) => <PlanningCard key={p.id} planning={p} crew={crew} goalName={goals.find((g) => g.id === p.goal_id)?.name} />)}
        </div>
      ) : (
        <div className="grid justify-items-start gap-3 rounded-2xl border border-dashed border-border p-5">
          <p className="text-[15px] font-medium">{past.length > 0 && filter === null ? "Nenhum planejamento em aberto" : "Nada planejado por aqui"}</p>
          <p className="text-[14px] text-muted-foreground">Junte roteiro, checklist, orçamento e quem pagou o quê de uma viagem, evento ou festa.</p>
          <Link href="/plans/new" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground no-underline hover:bg-primary-press hover:text-primary-foreground">Novo planejamento</Link>
        </div>
      )}

      {week.length > 0 && filter !== "done" ? (
        <section className="grid gap-1.5">
          <SectionHeader title="Para esta semana" action={<span className="text-[13px] text-muted-foreground">de todos os planos</span>} />
          <ul className={listBox}>
            {week.slice(0, 8).map(({ planning, item, payment, dueOn }) => {
              const cost = payment ? { cents: payment.amount_cents, estimated: false } : itemCost(item);
              const late = dueOn < today;
              return (
                <li key={`${item.id}${payment?.id ?? ""}`} className="group/row flex items-center gap-2 px-4 py-2.5">
                  {/* An instalment is paid on its item, where who paid is recorded. */}
                  {payment ? <span className="mr-1.5 flex size-6 shrink-0 items-center justify-center text-muted-foreground"><KindIcon kind={planning.kind} className="size-5" /></span> : <CheckButton of="item" id={item.id} done={false} label={item.title} />}
                  <Link href={`/plans/${planning.id}/items/${item.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-foreground no-underline hover:text-foreground">
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-[15px] font-medium leading-snug", DONE_TITLE)}>{payment ? `Pagar ${payment.label} · ${item.title}` : item.title}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        <span className={late ? "text-danger" : undefined}>{late ? "venceu" : payment ? "vence" : "até"} {formatDayShort(dueOn)}</span> · {planning.name}
                        {!payment && item.quotes.length > 0 ? ` · ${item.quotes.length} ${item.quotes.length === 1 ? "orçamento" : "orçamentos"}` : ""}
                      </span>
                    </span>
                    {cost.cents === null ? null : <Cost cents={cost.cents} estimated={cost.estimated} className="text-[14px]" />}
                  </Link>
                  <Responsible crew={crew} id={item.responsible_id} size={20} />
                </li>
              );
            })}
          </ul>
          {week.length > 8 ? <p className="px-1 text-[13px] text-muted-foreground">e mais {week.length - 8} nos planejamentos.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
