import Link from "next/link";
import { notFound } from "next/navigation";

import { chooseLinkAction, linkChargeAction, planStatusAction, unlinkChargeAction } from "@/app/(app)/purchases/actions";
import { IconLink, PageHeader, SectionHeader } from "@/components/app/bits";
import { PERSON_BG } from "@/components/app/couple";
import { HideValuesToggle } from "@/components/app/hide-values";
import { PlusIcon, SlidersIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { SavingForm } from "@/components/app/purchase-forms";
import { SubmitButton } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { debitCandidates, getPlan, purchaseCtx, type PlanLink } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { formatDayShort, monthBounds, monthOf, todayIn } from "@/lib/domain/dates";
import { formatBRL } from "@/lib/domain/money";
import { cheapest, lowestByDay, nextDayOfMonth, PLAN_KIND_ONE, priceChange, priceRange, readyMonth, storeInitials, WEEKDAY_LABEL } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata = { title: "Plano de compra · Prumo" };

const card = "overflow-hidden rounded-2xl border border-border bg-card";

function ago(iso: string | null): string | null {
  if (!iso) return null;
  const hours = Math.round((Date.now() - new Date(iso).getTime()) / 3600_000);
  if (hours < 1) return "agora há pouco";
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const data = await getPlan(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  const { plan, links, savings, charges, prices } = data;
  const today = todayIn();
  const household = ctx.household;
  const people = [household?.me, household?.partner].filter(Boolean) as NonNullable<typeof household>["me"][];
  const sorted = [...links].sort((a, b) => (a.price_cents ?? Infinity) - (b.price_cents ?? Infinity));
  const best = cheapest(links);
  const chosen = links.find((l) => l.id === plan.chosen_link_id) ?? null;
  const saved = savings.reduce((s, x) => s + x.amount_cents, 0);
  const goal = plan.kind === "big" ? (chosen?.price_cents ?? (plan.mode === "type" ? plan.budget_cents : best?.price_cents ?? plan.budget_cents)) : null;
  const ours = plan.space === "nosso";
  const shopping = plan.kind === "big" || plan.kind === "unforeseen";
  const active = plan.status === "active";

  return (
    <div className="grid gap-5">
      <PageHeader
        title={plan.name}
        subtitle={`${plan.kind === "big" ? "Compra grande" : PLAN_KIND_ONE[plan.kind]}${plan.mode === "type" ? " · tipo de produto" : ""} · ${ours ? "Nosso" : "Meu"}${plan.status === "bought" ? " · comprado" : plan.status === "archived" ? " · arquivado" : ""}`}
        back="/purchases"
        action={<div className="flex items-center gap-1"><HideValuesToggle /><IconLink href={`/purchases/${plan.id}/edit`} label="Editar plano"><SlidersIcon className="size-5" /></IconLink></div>}
      />

      {shopping && plan.mode === "product" ? <ProductView planId={plan.id} links={sorted} best={best} prices={prices} today={today} alertCents={plan.alert_below_cents} ours={ours} /> : null}
      {shopping && plan.mode === "type" ? <TypeView planId={plan.id} links={sorted} ceiling={plan.budget_cents} requirements={plan.requirements} chosenId={plan.chosen_link_id} active={active} /> : null}

      {plan.kind === "big" && goal ? (
        <section className="grid gap-2.5">
          <SectionHeader title="Juntando para comprar" action={<span className="tabular text-sm font-medium">{Math.min(100, Math.round((saved / goal) * 100))}%</span>} />
          <div className={cn(card, "grid gap-3 p-4")}>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Guardado ${formatBRL(saved)} de ${formatBRL(goal)}`}>
              {people.map((person) => {
                const mine = savings.filter((s) => s.user_id === person.userId).reduce((sum, s) => sum + s.amount_cents, 0);
                return mine > 0 ? <span key={person.userId} style={{ width: `${Math.min(100, (mine / goal) * 100)}%`, background: ours ? PERSON_BG[person.color] : "var(--primary)" }} /> : null;
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
              {ours
                ? people.map((person) => (
                    <span key={person.userId} className="flex items-center gap-1.5 text-muted-foreground">
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: PERSON_BG[person.color] }} />
                      {person.name} <span className="tabular text-foreground"><Money cents={savings.filter((s) => s.user_id === person.userId).reduce((sum, s) => sum + s.amount_cents, 0)} /></span>
                    </span>
                  ))
                : null}
              <span className="ml-auto tabular text-[15px] font-medium"><Money cents={saved} /></span>
            </div>
            <p className="text-sm text-muted-foreground">
              {saved >= goal ? (
                "O valor já está guardado. Dá para comprar à vista."
              ) : (
                <>
                  Faltam <span className="tabular font-medium text-foreground"><Money cents={goal - saved} /></span>.
                  {plan.monthly_saving_cents ? <> Guardando <Money cents={plan.monthly_saving_cents} /> por mês, dá para comprar à vista em <span className="font-medium text-foreground">{readyMonth(goal - saved, plan.monthly_saving_cents, today)}</span>.</> : null}
                </>
              )}
            </p>
            {active ? <SavingForm planId={plan.id} /> : null}
          </div>
        </section>
      ) : null}

      {plan.kind === "fixed" || plan.kind === "weekly" ? <RoutineView plan={plan} charges={charges} links={sorted} today={today} userId={user.id} ctx={ctx} /> : null}

      {active ? (
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/purchases/${plan.id}/edit`} className="flex min-h-12 items-center justify-center rounded-[10px] border border-border bg-card text-[15px] font-medium text-foreground no-underline hover:text-foreground">Editar plano</Link>
          <form action={planStatusAction}>
            <input type="hidden" name="id" value={plan.id} />
            <input type="hidden" name="status" value={shopping ? "bought" : "archived"} />
            <SubmitButton className="w-full" variant={shopping ? "default" : "outline"}>{shopping ? "Já compramos" : "Arquivar plano"}</SubmitButton>
          </form>
        </div>
      ) : (
        <form action={planStatusAction}>
          <input type="hidden" name="id" value={plan.id} />
          <input type="hidden" name="status" value="active" />
          <SubmitButton variant="outline" className="w-full">Reabrir plano</SubmitButton>
        </form>
      )}
    </div>
  );
}

function StoreMark({ store }: { store: string }) {
  return <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-[13px] font-semibold">{storeInitials(store)}</span>;
}

function LinkRow({ link, cheapestId, ceiling, label }: { link: PlanLink; cheapestId: string | null; ceiling?: number | null; label?: React.ReactNode }) {
  const over = ceiling && link.price_cents && link.price_cents > ceiling;
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <StoreMark store={link.store} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-medium">{label ?? link.store}</span>
          {link.id === cheapestId ? <span className="shrink-0 rounded-[4px] bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground">{label ? "Mais barato" : "Menor preço"}</span> : null}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">
          {[label ? link.details ?? link.store : link.price_note, label ? link.store : null, over ? "acima do teto" : null, link.check_failed_at ? "preço não conferido" : null].filter(Boolean).join(" · ") || " "}
        </span>
      </span>
      <span className="flex flex-col items-end gap-1">
        <span className="tabular text-[15px] font-medium">{link.price_cents ? <Money cents={link.price_cents} /> : "—"}</span>
        <span className="flex gap-3 text-[13px]">
          <Link href={`/purchases/${link.plan_id}/links/${link.id}`} className="no-underline">Editar</Link>
          <a href={link.url} target="_blank" rel="noopener noreferrer" className="no-underline">Abrir ↗</a>
        </span>
      </span>
    </li>
  );
}

function ProductView({ planId, links, best, prices, today, alertCents, ours }: { planId: string; links: PlanLink[]; best: PlanLink | null; prices: Array<{ checked_on: string; price_cents: number }>; today: string; alertCents: number | null; ours: boolean }) {
  const hero = best ?? links[0] ?? null;
  const change = priceChange(prices, today);
  const series = lowestByDay(prices);
  const checked = links.map((l) => l.last_checked_at).filter(Boolean).sort().pop() ?? null;
  return (
    <>
      {hero ? (
        <section className={cn(card, "grid gap-3 p-4")}>
          {hero.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- store images come from any host; no optimization proxy
            <img src={hero.image_url} alt="" referrerPolicy="no-referrer" loading="lazy" className="mx-auto max-h-52 w-auto rounded-[10px] object-contain" />
          ) : null}
          <p className="text-[13px] text-muted-foreground">{hero.store}</p>
          <h2 className="text-lg font-medium leading-snug">{hero.title}</h2>
          {hero.price_cents ? (
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="tabular text-[32px] font-medium tracking-[-0.02em]"><Money cents={hero.price_cents} /></span>
              {change ? <span className={cn("tabular text-sm", change < 0 ? "text-primary" : "text-muted-foreground")}>{change < 0 ? "▼" : "▲"} <Money cents={Math.abs(change)} /> em 30 dias</span> : null}
            </p>
          ) : null}
          <p className="text-[13px] text-muted-foreground">
            {links.length > 1 ? `Menor preço entre ${links.length} links` : "1 link salvo"}
            {checked ? ` · atualizado ${ago(checked)}` : ""}
          </p>
        </section>
      ) : (
        <EmptyLinks planId={planId} text="Salve o link do produto para acompanhar o preço." />
      )}

      {links.length ? (
        <section className="grid gap-2.5">
          <SectionHeader title="Onde comprar mesmo produto" />
          <ul className={cn(card, "divide-y divide-border")}>
            {links.map((link) => <LinkRow key={link.id} link={link} cheapestId={best?.id ?? null} />)}
          </ul>
          <Link href={`/purchases/link?plano=${planId}`} className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium no-underline"><PlusIcon className="size-4" /> Adicionar outro link deste produto</Link>
        </section>
      ) : null}

      {series.length >= 2 ? (
        <section className="grid gap-2.5">
          <SectionHeader title="Preço nos últimos 90 dias" action={<span className="text-[13px] text-muted-foreground">menor: <Money cents={Math.min(...series.map((p) => p.price_cents))} /></span>} />
          <div className={cn(card, "p-4")}>
            <PriceLine series={series} />
          </div>
        </section>
      ) : null}

      <Link href={`/purchases/${planId}/edit`} className={cn(card, "flex min-h-12 items-center justify-between gap-3 px-4 py-3 text-foreground no-underline hover:text-foreground")}>
        <span className="text-[15px]">{alertCents ? <>Avisar abaixo de <span className="tabular font-medium"><Money cents={alertCents} /></span></> : "Avisar quando o preço cair"}</span>
        <span className="text-[13px] text-muted-foreground">{alertCents ? (ours ? "Avisamos os dois" : "Pelo WhatsApp") : "Definir"}</span>
      </Link>
    </>
  );
}

/** One series (the lowest price of the day), thin line, the lowest point marked and labeled. */
function PriceLine({ series }: { series: Array<{ checked_on: string; price_cents: number }> }) {
  const w = 320;
  const h = 96;
  const pad = 8;
  const values = series.map((p) => p.price_cents);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const first = new Date(`${series[0].checked_on}T00:00:00Z`).getTime();
  const span = Math.max(1, new Date(`${series[series.length - 1].checked_on}T00:00:00Z`).getTime() - first);
  const x = (d: string) => pad + ((new Date(`${d}T00:00:00Z`).getTime() - first) / span) * (w - pad * 2);
  const y = (v: number) => (max === min ? h / 2 : pad + (1 - (v - min) / (max - min)) * (h - pad * 2));
  const path = series.map((p, i) => `${i ? "L" : "M"}${x(p.checked_on).toFixed(1)},${y(p.price_cents).toFixed(1)}`).join(" ");
  const low = series.find((p) => p.price_cents === min)!;
  return (
    <figure className="grid gap-1">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full" role="img" aria-label={`Menor preço do dia entre ${formatDayShort(series[0].checked_on)} e ${formatDayShort(series[series.length - 1].checked_on)}: de ${formatBRL(max)} a ${formatBRL(min)}`}>
        <line x1={pad} x2={w - pad} y1={y(min)} y2={y(min)} stroke="var(--border)" strokeDasharray="3 3" />
        <path d={path} fill="none" stroke="var(--primary)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {series.map((p) => (
          <circle key={p.checked_on} cx={x(p.checked_on)} cy={y(p.price_cents)} r={6} fill="transparent">
            <title>{`${formatDayShort(p.checked_on)}: ${formatBRL(p.price_cents)}`}</title>
          </circle>
        ))}
        <circle cx={x(low.checked_on)} cy={y(min)} r={4} fill="var(--primary)" stroke="var(--card)" strokeWidth={2} />
      </svg>
      <figcaption className="flex justify-between text-[12px] text-muted-foreground">
        <span>{formatDayShort(series[0].checked_on)}</span>
        <span>{formatDayShort(series[series.length - 1].checked_on)}</span>
      </figcaption>
    </figure>
  );
}

function TypeView({ planId, links, ceiling, requirements, chosenId, active }: { planId: string; links: PlanLink[]; ceiling: number | null; requirements: string[]; chosenId: string | null; active: boolean }) {
  const range = priceRange(links, ceiling);
  const best = cheapest(links);
  const chosen = links.find((l) => l.id === chosenId) ?? null;
  const pos = (v: number) => (range && range.max > range.min ? ((v - range.min) / (range.max - range.min)) * 100 : 50);
  return (
    <>
      <p className="text-sm text-muted-foreground">{chosen ? <>Modelo escolhido: <span className="font-medium text-foreground">{chosen.title}</span>. Os outros links ficam salvos como alternativas.</> : "Ainda sem modelo escolhido. Salvem opções e comparem aqui."}</p>

      {range ? (
        <section className="grid gap-2.5">
          <SectionHeader title={`Faixa de preço · ${range.count} ${range.count === 1 ? "modelo" : "modelos"}`} />
          <div className={cn(card, "grid gap-3 p-4")}>
            <div className="relative h-2 rounded-full bg-muted">
              <span className="absolute inset-y-0 rounded-full bg-primary/30" style={{ left: 0, right: 0 }} />
              {links.filter((l) => l.price_cents).map((l) => (
                <span key={l.id} className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" style={{ left: `${pos(l.price_cents!)}%` }} title={`${l.title}: ${formatBRL(l.price_cents!)}`} />
              ))}
              {ceiling && ceiling >= range.min && ceiling <= range.max ? <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 bg-foreground" style={{ left: `${pos(ceiling)}%` }} aria-hidden="true" /> : null}
            </div>
            <div className="flex justify-between text-[13px]">
              <span className="tabular font-medium"><Money cents={range.min} /></span>
              {ceiling ? <span className="text-muted-foreground">teto: <Money cents={ceiling} /></span> : null}
              <span className="tabular font-medium"><Money cents={range.max} /></span>
            </div>
            {ceiling ? <p className="text-[13px] text-muted-foreground">{range.fits} dos {range.count} modelos cabem no teto que {active ? "vocês definiram" : "foi definido"}.</p> : null}
          </div>
        </section>
      ) : null}

      {requirements.length ? (
        <section className="grid gap-2.5">
          <SectionHeader title="O que precisa ter" />
          <ul className="flex flex-wrap gap-2">
            {requirements.map((r) => <li key={r} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm">{r}</li>)}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-2.5">
        <SectionHeader title="Modelos salvos" action={links.length > 1 ? <span className="text-[13px] text-muted-foreground">ordenar: preço</span> : undefined} />
        {links.length ? (
          <ul className={cn(card, "divide-y divide-border")}>
            {links.map((link) => <LinkRow key={link.id} link={link} cheapestId={best?.id ?? null} ceiling={ceiling} label={link.title} />)}
          </ul>
        ) : (
          <EmptyLinks planId={planId} text="Salve o link de cada modelo que vocês estão considerando." />
        )}
        {links.length ? <Link href={`/purchases/link?plano=${planId}`} className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium no-underline"><PlusIcon className="size-4" /> Adicionar link de outro modelo</Link> : null}
      </section>

      {active && best && best.id !== chosenId ? (
        <form action={chooseLinkAction} className="grid gap-1.5">
          <input type="hidden" name="planId" value={planId} />
          <input type="hidden" name="linkId" value={best.id} />
          <SubmitButton className="w-full">Escolher o modelo de {formatBRL(best.price_cents!)}</SubmitButton>
          <p className="text-center text-[13px] text-muted-foreground">Os outros links ficam salvos como alternativas.</p>
        </form>
      ) : null}
    </>
  );
}

function EmptyLinks({ planId, text }: { planId: string; text: string }) {
  return (
    <Link href={`/purchases/link?plano=${planId}`} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground no-underline hover:text-foreground">
      {text}
      <PlusIcon className="size-4 shrink-0" />
    </Link>
  );
}

async function RoutineView({ plan, charges, links, today, userId, ctx }: { plan: Awaited<ReturnType<typeof getPlan>>["plan"]; charges: Awaited<ReturnType<typeof getPlan>>["charges"]; links: PlanLink[]; today: string; userId: string; ctx: Awaited<ReturnType<typeof purchaseCtx>> }) {
  const { start, end } = monthBounds(monthOf(today));
  const thisMonth = charges.filter((c) => c.charged_on >= start && c.charged_on <= end);
  const spent = thisMonth.reduce((s, c) => s + c.amount_cents, 0);
  // A fixed plan's purchase happens around its day of this month; a weekly one, around today.
  const target = plan.kind === "fixed" && plan.day_of_month ? nextDayOfMonth(start, plan.day_of_month) : today;
  const candidates = plan.status === "active" ? await debitCandidates(ctx, { date: target, cents: plan.budget_cents, merchantHint: null }) : [];
  return (
    <>
      <section className={cn(card, "grid gap-1 p-4")}>
        <p className="text-[13px] text-muted-foreground">
          {plan.kind === "fixed" ? `Todo mês${plan.day_of_month ? `, dia ${String(plan.day_of_month).padStart(2, "0")}` : ""}` : `Toda semana${plan.weekday !== null ? `, ${WEEKDAY_LABEL[plan.weekday].toLowerCase()}` : ""}`}
          {plan.category ? ` · ${plan.category}` : ""}
        </p>
        <p className="flex items-baseline gap-2">
          <span className="tabular text-[32px] font-medium tracking-[-0.02em]"><Money cents={plan.budget_cents ?? 0} /></span>
          <span className="text-sm text-muted-foreground">{plan.kind === "fixed" ? "por mês" : "por semana"}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          Neste mês: <span className="tabular font-medium text-foreground"><Money cents={spent} /></span>
          {plan.kind === "fixed" && plan.budget_cents && spent ? <> · <Money cents={Math.abs(plan.budget_cents - spent)} /> {spent <= plan.budget_cents ? "abaixo" : "acima"}</> : null}
        </p>
      </section>

      <section className="grid gap-2.5">
        <SectionHeader title="Débitos ligados" action={<Link href="/purchases/lists" className="flex min-h-11 items-center text-sm font-medium no-underline">Listas</Link>} />
        {charges.length ? (
          <ul className={cn(card, "divide-y divide-border")}>
            {charges.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-medium">{c.merchant ?? "Débito"}</span>
                  <span className="text-[13px] text-muted-foreground">{formatDayShort(c.charged_on)}{c.list_id ? " · com lista" : ""}</span>
                </span>
                <span className="tabular text-[15px] font-medium">− <Money cents={c.amount_cents} /></span>
                {c.user_id === userId ? (
                  <form action={unlinkChargeAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <SubmitButton variant="ghost" pendingText="…" className="min-h-9 px-2 text-[13px]">Desligar</SubmitButton>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground">Quando a compra cair no banco, ligue o débito aqui para acompanhar o plano.</p>
        )}
      </section>

      {candidates.length ? (
        <section className="grid gap-2.5">
          <SectionHeader title="Parece a compra deste plano?" />
          <ul className={cn(card, "divide-y divide-border")}>
            {candidates.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-medium">{d.merchant ?? "Débito"}</span>
                  <span className="text-[13px] text-muted-foreground">{formatDayShort(d.transaction_date)}</span>
                </span>
                <span className="tabular text-[15px] font-medium">− <Money cents={d.amount_cents} /></span>
                <form action={linkChargeAction}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="transactionId" value={d.id} />
                  <SubmitButton variant="outline" pendingText="…" className="min-h-9 px-3 text-[13px]">É este</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted-foreground">Mostramos só os seus débitos. {ctx.household?.partner && plan.space === "nosso" ? "Cada um liga os próprios débitos." : ""}</p>
        </section>
      ) : null}

      {links.length ? (
        <section className="grid gap-2.5">
          <SectionHeader title="Links" />
          <ul className={cn(card, "divide-y divide-border")}>
            {links.map((link) => <LinkRow key={link.id} link={link} cheapestId={cheapest(links)?.id ?? null} />)}
          </ul>
        </section>
      ) : null}
      <Link href={`/purchases/link?plano=${plan.id}`} className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium no-underline"><PlusIcon className="size-4" /> Adicionar link</Link>
    </>
  );
}

