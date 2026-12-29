import Link from "next/link";

import { PageHeader, SectionHeader } from "@/components/app/bits";
import { SpaceSwitcher } from "@/components/app/couple";
import { HideValuesToggle } from "@/components/app/hide-values";
import { ChevronRightIcon, PlusIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { requireUser } from "@/lib/auth/session";
import { linkTargets, loadLists, purchaseCtx } from "@/lib/application/purchases";
import { formatDayShort, instantToDate } from "@/lib/domain/dates";
import { listTotals } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Listas · Prumo" };

const row = "flex min-h-14 items-center gap-3 px-4 py-3 text-foreground no-underline hover:bg-[#fafaf8] hover:text-foreground";

export default async function ListsPage() {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const [lists, plans] = await Promise.all([loadLists(ctx), linkTargets(ctx, ["fixed", "weekly", "big", "unforeseen"])]);
  const household = ctx.household;
  const partner = household?.partner ?? null;
  const planName = new Map(plans.map((p) => [p.id, p.name]));
  const market = lists.filter((l) => l.kind === "market");
  const diverse = lists.filter((l) => l.kind === "diverse");
  const openMarket = market.filter((l) => l.status === "open");
  const doneMarket = market.filter((l) => l.status === "done").slice(0, 6);

  return (
    <div className="grid gap-5">
      {partner && household ? <SpaceSwitcher space={ctx.space} me={household.me} partner={partner} returnTo="/purchases/lists" /> : null}
      <PageHeader title="Listas" subtitle="O que comprar, separado do quanto gastar." back="/purchases" action={<HideValuesToggle />} />
      <p className="-mt-3 text-sm text-muted-foreground">Depois da compra, cada lista se liga ao débito do banco.</p>

      <section className="grid gap-2.5">
        <SectionHeader title={<>Mercado <span className="font-normal text-muted-foreground">ligadas aos planos fixos e semanais</span></>} />
        {market.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {openMarket.map((list) => {
              const totals = listTotals(list.items);
              const cart = list.items.filter((i) => i.status === "cart").length;
              return (
                <li key={list.id}>
                  <Link href={`/purchases/lists/${list.id}`} className={row}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-medium">{list.name}</span>
                      <span className="truncate text-[13px] text-muted-foreground">
                        {totals.count} {totals.count === 1 ? "item" : "itens"}
                        {list.plan_id && planName.get(list.plan_id) ? ` · plano ${planName.get(list.plan_id)}` : ""}
                        {cart ? ` · ${cart} no carrinho agora` : ""}
                      </span>
                    </span>
                    <span className="tabular text-[15px] font-medium">≈ <Money cents={totals.estimateCents} /></span>
                  </Link>
                </li>
              );
            })}
            {doneMarket.map((list) => (
              <li key={list.id}>
                <Link href={`/purchases/lists/${list.id}`} className={row}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-medium text-muted-foreground">{list.name}</span>
                    <span className="truncate text-[13px] text-muted-foreground">
                      {list.transaction_id ? "Ligada ao débito" : "Concluída"}
                      {list.done_at ? ` em ${formatDayShort(instantToDate(list.done_at))}` : ""} · {list.items.length} {list.items.length === 1 ? "item" : "itens"}
                    </span>
                  </span>
                  <span className="tabular text-[15px] text-muted-foreground">{list.paid_cents ? <Money cents={list.paid_cents} /> : null}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Link href="/purchases/lists/new?tipo=mercado" className="flex min-h-12 items-center justify-center gap-1.5 rounded-[10px] border border-border bg-card text-[15px] font-medium text-foreground no-underline hover:text-foreground"><PlusIcon className="size-4" /> Lista de mercado</Link>
      </section>

      <section className="grid gap-2.5">
        <SectionHeader title={<>Diversas <span className="font-normal text-muted-foreground">enxoval, eventos, mudança</span></>} />
        {diverse.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {diverse.map((list) => {
              const totals = listTotals(list.items);
              const spent = list.items.filter((i) => i.status === "bought").reduce((s, i) => s + (i.price_cents ?? i.estimate_cents ?? 0), 0);
              const done = list.items.filter((i) => i.status !== "todo").length;
              return (
                <li key={list.id}>
                  <Link href={`/purchases/lists/${list.id}`} className={row}>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate text-[15px] font-medium">{list.name}</span>
                      <span className="truncate text-[13px] text-muted-foreground">
                        {done} de {totals.count} itens{totals.gifts ? ` · ${totals.gifts} ${totals.gifts === 1 ? "presente" : "presentes"}` : ""}
                        {list.hidden_from ? ` · escondida de ${partner?.name ?? "seu par"}` : ""}
                      </span>
                      {list.budget_cents ? (
                        <span className="text-[13px] text-muted-foreground">
                          Gasto <Money cents={spent} /> de <Money cents={list.budget_cents} />
                          {list.hidden_from ? " · modo surpresa" : ""}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRightIcon className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
        <Link href="/purchases/lists/new?tipo=diversa" className="flex min-h-12 items-center justify-center gap-1.5 rounded-[10px] border border-border bg-card text-[15px] font-medium text-foreground no-underline hover:text-foreground"><PlusIcon className="size-4" /> Lista diversa</Link>
      </section>
    </div>
  );
}
