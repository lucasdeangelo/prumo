import Link from "next/link";

import { pasteLinkAction } from "@/app/(app)/purchases/actions";
import { IconLink, PageHeader, SectionHeader } from "@/components/app/bits";
import { SpaceSwitcher } from "@/components/app/couple";
import { HideValuesToggle } from "@/components/app/hide-values";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { WarmLink } from "@/components/app/pick-link";
import { Input, SubmitButton } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { loadPurchasesHome, purchaseCtx, type Plan, type PlanLink } from "@/lib/application/purchases";
import { daysBetween, formatDayShort, monthBounds, monthOf, todayIn } from "@/lib/domain/dates";
import { listTotals, nextDayOfMonth, plannedForMonth, PLAN_KIND_LABEL, PLAN_KINDS, priceChange, priceRange, readyMonth, cheapest, weekOfMonth, weekStart, WEEKDAY_LABEL, type PlanKind } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata = { title: "Compras · Prumo" };

const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
const row = "flex min-h-14 items-center gap-3 px-4 py-3 text-foreground no-underline hover:bg-[#fafaf8] hover:text-foreground";

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const today = todayIn();
  const month = monthOf(today);
  const { start, end } = monthBounds(month);
  const home = await loadPurchasesHome(ctx, today);
  const household = ctx.household;
  const partner = household?.partner ?? null;
  const nosso = ctx.space === "nosso";

  const planned = plannedForMonth(home.plans, home.reserve?.monthly_cents ?? null, month);
  const monthCharges = home.charges.filter((c) => c.charged_on >= start && c.charged_on <= end);
  const bought = monthCharges.reduce((s, c) => s + c.amount_cents, 0);
  const filter = PLAN_KINDS.includes(tipo as PlanKind) ? (tipo as PlanKind) : null;
  const byKind = (kind: PlanKind) => home.plans.filter((p) => p.kind === kind);
  const linksOf = (plan: Plan) => home.links.filter((l) => l.plan_id === plan.id);
  const savedOf = (plan: Plan) => home.savings.filter((s) => s.plan_id === plan.id).reduce((sum, s) => sum + s.amount_cents, 0);
  const chargesOf = (plan: Plan) => home.charges.filter((c) => c.plan_id === plan.id);
  const openMarket = home.lists.find((l) => l.kind === "market" && l.status === "open");
  const openDiverse = home.lists.filter((l) => l.kind === "diverse" && l.status === "open");
  const show = (kind: PlanKind) => !filter || filter === kind;
  const { week, weeks } = weekOfMonth(today);

  return (
    <div className="grid gap-5">
      {partner && household ? <SpaceSwitcher space={ctx.space} me={household.me} partner={partner} returnTo="/purchases" /> : null}
      <PageHeader
        title="Planos de compra"
        subtitle={nosso ? `Do casal · ${household!.me.name} e ${partner!.name} veem e editam` : partner ? "Só você vê" : undefined}
        action={<div className="flex items-center gap-1"><HideValuesToggle /><IconLink href="/purchases/new" label="Novo plano" tone="tint"><PlusIcon className="size-5" strokeWidth={1.8} /></IconLink></div>}
      />

      <form action={pasteLinkAction} className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Cole o link de um produto</span>
          <LinkIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input name="url" type="text" inputMode="url" placeholder="Cole o link de um produto" required className="pl-11" />
        </label>
        <SubmitButton variant="outline" pendingText="Lendo…" className="shrink-0">Colar</SubmitButton>
      </form>

      <section className="grid gap-2.5">
        <SectionHeader title="Listas" action={<Link href="/purchases/lists" className="flex min-h-11 items-center text-sm font-medium no-underline">Ver todas</Link>} />
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          <li>
            <WarmLink href={openMarket ? `/purchases/lists/${openMarket.id}` : "/purchases/lists/new?tipo=mercado"} className={row}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-medium">{openMarket ? openMarket.name : "Lista do mercado"}</span>
                <span className="text-[13px] text-muted-foreground">
                  {openMarket ? (
                    <>
                      {openMarket.items.length} {openMarket.items.length === 1 ? "item" : "itens"} · ≈ <Money cents={listTotals(openMarket.items).estimateCents} />
                    </>
                  ) : (
                    "Criar a lista do mês"
                  )}
                </span>
              </span>
              <ChevronRightIcon className="size-4 text-muted-foreground" />
            </WarmLink>
          </li>
          <li>
            <WarmLink href={openDiverse.length === 1 ? `/purchases/lists/${openDiverse[0].id}` : openDiverse.length ? "/purchases/lists" : "/purchases/lists/new?tipo=diversa"} className={row}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-medium">Listas diversas</span>
                <span className="truncate text-[13px] text-muted-foreground">{openDiverse.length ? openDiverse.map((l) => l.name).join(", ") : "Enxoval, aniversário, mudança"}</span>
              </span>
              <ChevronRightIcon className="size-4 text-muted-foreground" />
            </WarmLink>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="flex flex-col gap-1.5">
          <span className="label-mono text-[#cfe0d8]">Planejado para {monthName.format(new Date(`${month}-01T00:00:00Z`))}</span>
          <span className="tabular text-[40px] font-medium leading-[1.05] tracking-[-0.03em]"><Money cents={planned.total} /></span>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-white/20 pt-3.5">
          <span className="flex flex-col gap-0.5 text-xs text-[#cfe0d8]">Já comprado<span className="tabular text-[15px] font-medium text-white"><Money cents={bought} /></span></span>
          <span className="flex flex-col gap-0.5 text-xs text-[#cfe0d8]">Ainda falta<span className="tabular text-[15px] font-medium text-white"><Money cents={Math.max(0, planned.total - bought)} /></span></span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-white/20 pt-3 text-[13px] text-[#cfe0d8] sm:grid-cols-4">
          {PLAN_KINDS.map((kind) => (
            <span key={kind} className="flex justify-between gap-2">{PLAN_KIND_LABEL[kind]}<span className="tabular text-white"><Money cents={planned[kind]} /></span></span>
          ))}
        </div>
      </section>

      <nav className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" aria-label="Filtrar planos">
        {[{ key: null, label: "Todas" }, ...PLAN_KINDS.map((k) => ({ key: k, label: `${PLAN_KIND_LABEL[k]} · ${byKind(k).length}` }))].map((chip) => (
          <Link
            key={chip.label}
            href={chip.key ? `/purchases?tipo=${chip.key}` : "/purchases"}
            aria-current={filter === chip.key ? "page" : undefined}
            className={cn("inline-flex min-h-9 shrink-0 items-center rounded-[6px] px-3 text-sm no-underline", filter === chip.key ? "bg-foreground text-white hover:text-white" : "border border-border bg-card text-foreground hover:text-foreground")}
          >
            {chip.label}
          </Link>
        ))}
      </nav>

      {show("big") ? (
        <section className="grid gap-2.5">
          <SectionHeader title={<>Grandes <span className="font-normal text-muted-foreground">juntando aos poucos</span></>} action={<Link href="/purchases/new?tipo=big" className="flex min-h-11 items-center text-sm font-medium no-underline">Novo</Link>} />
          {byKind("big").length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {byKind("big").map((plan) => {
                const links = linksOf(plan);
                const saved = savedOf(plan);
                const best = cheapest(links);
                const range = plan.mode === "type" ? priceRange(links, plan.budget_cents) : null;
                const goal = plan.budget_cents ?? best?.price_cents ?? null;
                const change = plan.mode === "product" ? priceChange(home.prices.filter((p) => links.some((l) => l.id === p.link_id)), today) : null;
                const ready = goal ? readyMonth(goal - saved, plan.monthly_saving_cents, today) : null;
                return (
                  <li key={plan.id}>
                    <Link href={`/purchases/${plan.id}`} className={cn(row, "flex-col items-stretch gap-2")}>
                      <span className="flex items-start gap-3">
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-[15px] font-medium">{plan.name}</span>
                          <span className="text-[13px] text-muted-foreground">
                            {plan.mode === "type" ? `Tipo de produto · ${links.length} ${links.length === 1 ? "modelo" : "modelos"}` : `Produto · ${links.length} ${links.length === 1 ? "link salvo" : "links salvos"}`}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-0.5 text-right">
                          <span className="tabular text-[15px] font-medium">
                            {range && range.count > 1 ? <><Money cents={range.min} /> a <Money cents={range.max} /></> : best?.price_cents ? <Money cents={best.price_cents} /> : goal ? <Money cents={goal} /> : "—"}
                          </span>
                          {change ? <span className={cn("tabular text-[12px]", change < 0 ? "text-primary" : "text-muted-foreground")}>{change < 0 ? "▼" : "▲"} <Money cents={Math.abs(change)} /> em 30 dias</span> : null}
                        </span>
                      </span>
                      {goal ? <Progress value={saved} total={goal} /> : null}
                      <span className="flex justify-between gap-2 text-[13px] text-muted-foreground">
                        <span>Guardado <Money cents={saved} />{goal ? <> de <Money cents={goal} /></> : null}</span>
                        <span>{ready ? `compra em ${ready}` : plan.monthly_saving_cents ? <><Money cents={plan.monthly_saving_cents} />/mês</> : null}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty text="Geladeira, fogão, viagem: junte aos poucos e compare preços." href="/purchases/new?tipo=big" />
          )}
        </section>
      ) : null}

      {show("fixed") ? (
        <section className="grid gap-2.5">
          <SectionHeader title={<>Fixas <span className="font-normal text-muted-foreground">todo mês · <Money cents={planned.fixed} /></span></>} action={<Link href="/purchases/new?tipo=fixed" className="flex min-h-11 items-center text-sm font-medium no-underline">Novo</Link>} />
          {byKind("fixed").length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {byKind("fixed").map((plan) => {
                const paid = chargesOf(plan).filter((c) => c.charged_on >= start && c.charged_on <= end).reduce((s, c) => s + c.amount_cents, 0);
                const next = plan.day_of_month ? nextDayOfMonth(today, plan.day_of_month) : null;
                const inDays = next ? daysBetween(today, next) : null;
                const links = linksOf(plan).length;
                return (
                  <li key={plan.id}>
                    <Link href={`/purchases/${plan.id}`} className={row}>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[15px] font-medium">{plan.name}</span>
                        <span className="text-[13px] text-muted-foreground">
                          {[plan.day_of_month ? `Dia ${String(plan.day_of_month).padStart(2, "0")}` : null, plan.category, links ? `${links} ${links === 1 ? "link" : "links"}` : null].filter(Boolean).join(" · ")}
                          {paid ? <> · Comprado · <Money cents={paid} /></> : null}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-0.5">
                        <span className="tabular text-[15px] font-medium"><Money cents={plan.budget_cents ?? 0} /></span>
                        {!paid && inDays !== null ? <span className="text-[12px] text-muted-foreground">{inDays === 0 ? "hoje" : `em ${inDays} ${inDays === 1 ? "dia" : "dias"}`}</span> : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty text="A compra do mês, a farmácia, a ração: o que se repete todo mês." href="/purchases/new?tipo=fixed" />
          )}
        </section>
      ) : null}

      {show("weekly") ? (
        <section className="grid gap-2.5">
          <SectionHeader title={<>Semanais <span className="font-normal text-muted-foreground">semana {week} de {weeks}</span></>} action={<Link href="/purchases/new?tipo=weekly" className="flex min-h-11 items-center text-sm font-medium no-underline">Novo</Link>} />
          {byKind("weekly").length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {byKind("weekly").map((plan) => {
                const thisWeek = chargesOf(plan).filter((c) => c.charged_on >= weekStart(today) && c.charged_on <= today);
                const spent = thisWeek.reduce((s, c) => s + c.amount_cents, 0);
                const last = chargesOf(plan)[0];
                const diff = last && plan.budget_cents ? plan.budget_cents - last.amount_cents : null;
                return (
                  <li key={plan.id}>
                    <Link href={`/purchases/${plan.id}`} className={row}>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[15px] font-medium">{plan.name}</span>
                        <span className="text-[13px] text-muted-foreground">
                          {last && !thisWeek.length ? (
                            <>
                              {WEEKDAY_LABEL[new Date(`${last.charged_on}T00:00:00Z`).getUTCDay()]}, {formatDayShort(last.charged_on)}: <Money cents={last.amount_cents} />
                              {diff ? <> · <Money cents={Math.abs(diff)} /> {diff > 0 ? "abaixo" : "acima"}</> : null}
                            </>
                          ) : (
                            <>Esta semana: <Money cents={spent} /></>
                          )}
                        </span>
                      </span>
                      <span className="tabular text-[15px] font-medium"><Money cents={plan.budget_cents ?? 0} /><span className="text-[13px] font-normal text-muted-foreground">/sem</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty text="Feira, padaria, hortifruti: o que se compra toda semana." href="/purchases/new?tipo=weekly" />
          )}
        </section>
      ) : null}

      {show("unforeseen") ? (
        <section className="grid gap-2.5">
          <SectionHeader title={<>Imprevistos <span className="font-normal text-muted-foreground">se acontecer</span></>} action={<Link href="/purchases/new?tipo=unforeseen" className="flex min-h-11 items-center text-sm font-medium no-underline">Novo</Link>} />
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <Link href="/purchases/reserve" className={cn(row, "flex-col items-stretch gap-2")}>
              <span className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-medium">Reserva para imprevistos</span>
                <span className="tabular text-[15px] font-medium">
                  <Money cents={home.reserve?.balance_cents ?? 0} />
                  {home.reserve?.target_cents ? <span className="font-normal text-muted-foreground"> de <Money cents={home.reserve.target_cents} /></span> : null}
                </span>
              </span>
              {home.reserve?.target_cents ? <Progress value={home.reserve.balance_cents} total={home.reserve.target_cents} /> : null}
              <span className="text-[13px] text-muted-foreground">
                {home.reserve ? <ReserveNote plans={byKind("unforeseen")} links={home.links} reserve={home.reserve} nosso={nosso} /> : "Defina quanto guardar para o que não dá para prever."}
              </span>
            </Link>
            {byKind("unforeseen").length ? (
              <ul className="divide-y divide-border border-t border-border">
                {byKind("unforeseen").map((plan) => {
                  const links = linksOf(plan);
                  const best = cheapest(links);
                  return (
                    <li key={plan.id}>
                      <Link href={`/purchases/${plan.id}`} className={row}>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-[15px] font-medium">{plan.name}</span>
                          <span className="text-[13px] text-muted-foreground">{[plan.category, links.length ? `${links.length} ${links.length === 1 ? "link" : "links"}${links.length > 1 ? " · menor preço" : ""}` : null].filter(Boolean).join(" · ") || "Sem link ainda"}</span>
                        </span>
                        <span className="tabular text-[15px] font-medium">≈ <Money cents={best?.price_cents ?? plan.budget_cents ?? 0} /></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ReserveNote({ plans, links, reserve, nosso }: { plans: Plan[]; links: PlanLink[]; reserve: { balance_cents: number; monthly_cents: number | null }; nosso: boolean }) {
  const costs = plans.map((p) => cheapest(links.filter((l) => l.plan_id === p.id))?.price_cents ?? p.budget_cents ?? 0);
  const covers = costs.length > 0 && costs.every((c) => c <= reserve.balance_cents);
  return (
    <>
      {reserve.monthly_cents ? <>{nosso ? "Vocês guardam" : "Você guarda"} <Money cents={reserve.monthly_cents} /> por mês. </> : null}
      {costs.length ? (covers ? "Dá para cobrir qualquer item abaixo hoje." : "Ainda não cobre todos os itens abaixo.") : null}
    </>
  );
}

function Progress({ value, total }: { value: number; total: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / total) * 100)));
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% guardado`}>
      <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
    </span>
  );
}

function Empty({ text, href }: { text: string; href: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground no-underline hover:text-foreground">
      {text}
      <PlusIcon className="size-4 shrink-0" />
    </Link>
  );
}
