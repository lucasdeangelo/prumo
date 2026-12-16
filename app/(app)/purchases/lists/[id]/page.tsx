import Link from "next/link";
import { notFound } from "next/navigation";

import { itemStatusAction, removeItemAction } from "@/app/(app)/purchases/actions";
import { PageHeader, SectionHeader } from "@/components/app/bits";
import { Avatar, type Person } from "@/components/app/couple";
import { HideValuesToggle } from "@/components/app/hide-values";
import { Money } from "@/components/app/money";
import { AddItemForm, RepeatListButton } from "@/components/app/purchase-forms";
import { Input, SubmitButton } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { getList, purchaseCtx, type ListItem } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { formatDayShort } from "@/lib/domain/dates";
import { listTotals } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata = { title: "Lista · Prumo" };

const card = "overflow-hidden rounded-2xl border border-border bg-card";
const FILTERS = [
  { key: "todos", label: "Todos", match: () => true },
  { key: "faltam", label: "Faltam", match: (i: ListItem) => i.status === "todo" },
  { key: "comprados", label: "Comprados", match: (i: ListItem) => i.status === "bought" || i.status === "cart" },
  { key: "presentes", label: "Presentes", match: (i: ListItem) => i.status === "gift" },
] as const;

function bySection(items: ListItem[]) {
  const groups = new Map<string, ListItem[]>();
  for (const item of items) groups.set(item.section ?? "", [...(groups.get(item.section ?? "") ?? []), item]);
  // Named sections first, in the order they first appear; loose items at the end.
  return [...groups].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0));
}

export default async function ListPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ f?: string }> }) {
  const { id } = await params;
  const { f } = await searchParams;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { list, items, plan } = await getList(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  const household = ctx.household;
  const people = new Map<string, Person>([household?.me, household?.partner].filter(Boolean).map((m) => [m!.userId, m!]));
  const totals = listTotals(items);
  const open = list.status === "open";
  const ours = list.space === "nosso";
  const sections = [...new Set(items.map((i) => i.section).filter(Boolean) as string[])];
  const who = ours && household?.partner ? `${household.me.name} e ${household.partner.name} editam` : "Só você vê";

  if (list.kind === "market") {
    const budget = plan?.budget_cents ?? null;
    const over = budget ? totals.estimateCents - budget : null;
    return (
      <div className="grid gap-5">
        <PageHeader title={list.name} subtitle={`${ours ? "Nosso" : "Meu"} · ${who}`} back="/purchases/lists" action={<HideValuesToggle />} />
        {plan ? <p className="-mt-3 text-sm text-muted-foreground">Plano <Link href={`/purchases/${plan.id}`}>{plan.name}</Link>{budget ? <> · orçamento <Money cents={budget} /></> : null}</p> : null}

        <section className={cn(card, "grid gap-1 p-4")}>
          <span className="label-mono text-muted-foreground">{open ? "Estimado" : "Pago"}</span>
          <span className="tabular text-[32px] font-medium tracking-[-0.02em]"><Money cents={open ? totals.estimateCents : list.paid_cents ?? totals.estimateCents} /></span>
          {open && over ? <span className="text-sm text-muted-foreground"><Money cents={Math.abs(over)} /> {over > 0 ? "acima" : "abaixo"} do plano</span> : null}
          {!open && list.paid_cents ? <span className="text-sm text-muted-foreground">Estimado <Money cents={totals.estimateCents} /> · ligada ao débito{list.done_at ? ` em ${formatDayShort(list.done_at.slice(0, 10))}` : ""}</span> : null}
          {open ? (
            <span className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-3 text-sm">
              <span>No carrinho: {totals.doneCount} de {totals.count}</span>
              <span className="tabular text-muted-foreground">≈ <Money cents={totals.doneCents} /></span>
            </span>
          ) : null}
        </section>

        {open ? <AddItemForm listId={list.id} sections={sections} kind="market" /> : null}
        {open ? <RepeatListButton listId={list.id} label="Repetir os itens da última lista" /> : null}

        {bySection(items).map(([section, group]) => (
          <section key={section || "-"} className="grid gap-2">
            <SectionHeader title={<>{section || "Outros"} <span className="font-normal text-muted-foreground">· {group.filter((i) => i.status !== "todo").length} de {group.length}</span></>} />
            <ul className={cn(card, "divide-y divide-border")}>
              {group.map((item) => <MarketRow key={item.id} item={item} open={open} person={item.bought_by ? people.get(item.bought_by) : undefined} />)}
            </ul>
          </section>
        ))}
        {items.length === 0 ? <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground">Lista vazia. Adicione itens acima, vários de uma vez separados por vírgula.</p> : null}

        {open && items.length ? (
          <div className="grid gap-1.5">
            <Link href={`/purchases/lists/${list.id}/debit`} className="flex min-h-12 items-center justify-center rounded-[10px] bg-primary text-[15px] font-medium text-primary-foreground no-underline hover:bg-primary-press hover:text-primary-foreground">Terminei as compras</Link>
            <p className="text-center text-[13px] text-muted-foreground">Quando o débito cair no banco, a gente liga ele a esta lista.</p>
          </div>
        ) : null}
      </div>
    );
  }

  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0];
  const spent = items.filter((i) => i.status === "bought").reduce((s, i) => s + (i.price_cents ?? i.estimate_cents ?? 0), 0);
  const shown = items.filter(filter.match);
  return (
    <div className="grid gap-5">
      <PageHeader title={list.name} subtitle={`Lista diversa · ${ours ? "Nosso" : "Meu"}${list.hidden_from ? ` · escondida de ${household?.partner?.name ?? "seu par"}` : ""}`} back="/purchases/lists" action={<HideValuesToggle />} />
      {list.note ? <p className="-mt-3 text-sm text-muted-foreground">{list.note} · {items.length} itens</p> : null}

      <section className={cn(card, "grid gap-3 p-4")}>
        <div className="flex items-end justify-between gap-3">
          <span className="grid gap-0.5"><span className="label-mono text-muted-foreground">Gasto até agora</span><span className="tabular text-[28px] font-medium tracking-[-0.02em]"><Money cents={spent} /></span></span>
          {list.budget_cents ? <span className="grid gap-0.5 text-right"><span className="label-mono text-muted-foreground">Orçamento</span><span className="tabular text-[15px] font-medium"><Money cents={list.budget_cents} /></span></span> : null}
        </div>
        {list.budget_cents ? (
          <span className="block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.round((spent / list.budget_cents) * 100))}%` }} /></span>
        ) : null}
        <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-[13px] text-muted-foreground">
          <span>Comprados <span className="block text-[15px] font-medium text-foreground">{items.filter((i) => i.status === "bought").length}</span></span>
          <span>Presentes <span className="block text-[15px] font-medium text-foreground">{totals.gifts}</span></span>
          <span>Faltam {totals.leftCount} <span className="block tabular text-[15px] font-medium text-foreground">≈ <Money cents={totals.leftCents} /></span></span>
        </div>
      </section>

      <AddItemForm listId={list.id} sections={sections} kind="diverse" />

      <nav className="-mx-5 flex gap-2 overflow-x-auto px-5" aria-label="Filtrar itens">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={x.key === "todos" ? `/purchases/lists/${list.id}` : `/purchases/lists/${list.id}?f=${x.key}`}
            aria-current={filter.key === x.key ? "page" : undefined}
            className={cn("inline-flex min-h-9 shrink-0 items-center rounded-[6px] px-3 text-sm no-underline", filter.key === x.key ? "bg-foreground text-white hover:text-white" : "border border-border bg-card text-foreground hover:text-foreground")}
          >
            {x.label} · {items.filter(x.match).length}
          </Link>
        ))}
      </nav>

      {bySection(shown).map(([section, group]) => {
        const all = items.filter((i) => (i.section ?? "") === section);
        return (
          <section key={section || "-"} className="grid gap-2">
            <SectionHeader title={<>{section || "Outros"} <span className="font-normal text-muted-foreground">· {all.filter((i) => i.status !== "todo").length} de {all.length}</span></>} />
            <ul className={cn(card, "divide-y divide-border")}>
              {group.map((item) => <DiverseRow key={item.id} item={item} person={item.bought_by ? people.get(item.bought_by) : undefined} />)}
            </ul>
          </section>
        );
      })}
      {shown.length === 0 ? <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground">Nada aqui ainda.</p> : null}
    </div>
  );
}

function MarketRow({ item, open, person }: { item: ListItem; open: boolean; person?: Person }) {
  const inCart = item.status !== "todo";
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      {open ? (
        <form action={itemStatusAction}>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="status" value={inCart ? "todo" : "cart"} />
          <button type="submit" aria-pressed={inCart} aria-label={inCart ? `Tirar ${item.name} do carrinho` : `Pôr ${item.name} no carrinho`} className="flex size-11 items-center justify-center rounded-full hover:bg-muted">
            <span className={cn("flex size-6 items-center justify-center rounded-[6px] border-2 text-[13px] text-white", inCart ? "border-primary bg-primary" : "border-border bg-card")}>{inCart ? "✓" : ""}</span>
          </button>
        </form>
      ) : (
        <span className={cn("ml-2.5 flex size-6 items-center justify-center rounded-[6px] border-2 text-[13px] text-white", inCart ? "border-primary bg-primary" : "border-border")}>{inCart ? "✓" : ""}</span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("truncate text-[15px]", inCart && "text-muted-foreground line-through decoration-border")}>{item.name}</span>
        {item.quantity ? <span className="text-[13px] text-muted-foreground">{item.quantity}</span> : null}
      </span>
      {person ? <Avatar person={person} size={22} /> : null}
      {item.estimate_cents || item.price_cents ? <span className="tabular text-[14px] text-muted-foreground"><Money cents={item.price_cents ?? item.estimate_cents!} /></span> : null}
      {open ? (
        <form action={removeItemAction}>
          <input type="hidden" name="id" value={item.id} />
          <button type="submit" aria-label={`Remover ${item.name}`} className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">×</button>
        </form>
      ) : null}
    </li>
  );
}

function DiverseRow({ item, person }: { item: ListItem; person?: Person }) {
  const label = item.status === "bought" ? "Comprado" : item.status === "gift" ? "Presente" : "Falta";
  const detail = [
    item.quantity,
    item.status === "bought" && person && item.bought_at ? `${person.name} comprou em ${formatDayShort(item.bought_at.slice(0, 10))}` : null,
    item.status === "gift" ? item.note ?? "Ganhamos" : null,
  ].filter(Boolean).join(" · ");
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-medium">{item.name}</span>
            <span className="truncate text-[13px] text-muted-foreground">{detail || (item.url ? "1 link" : " ")}</span>
          </span>
          <span className="flex flex-col items-end gap-1">
            <span className={cn("rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium", item.status === "todo" ? "bg-muted text-muted-foreground" : "bg-secondary text-secondary-foreground")}>{label}</span>
            <span className="tabular text-[14px]">{item.status === "gift" ? "—" : item.price_cents || item.estimate_cents ? <Money cents={item.price_cents ?? item.estimate_cents!} /> : null}</span>
          </span>
          {person && item.status === "bought" ? <Avatar person={person} size={22} /> : null}
        </summary>
        <div className="grid gap-2 border-t border-border bg-[#fafaf8] px-4 py-3">
          {item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer" className="truncate text-sm">Abrir link ↗</a> : null}
          {item.status === "todo" ? (
            <>
              <form action={itemStatusAction} className="flex gap-2">
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="status" value="bought" />
                <Input name="price" inputMode="decimal" placeholder="Quanto pagou (opcional)" aria-label="Quanto pagou" className="min-h-10 tabular" />
                <SubmitButton pendingText="…" className="shrink-0">Comprei</SubmitButton>
              </form>
              <form action={itemStatusAction} className="flex gap-2">
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="status" value="gift" />
                <Input name="note" maxLength={80} placeholder="De quem? (opcional)" aria-label="De quem foi o presente" className="min-h-10" />
                <SubmitButton variant="outline" pendingText="…" className="shrink-0">Ganhamos</SubmitButton>
              </form>
            </>
          ) : (
            <form action={itemStatusAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="status" value="todo" />
              <SubmitButton variant="outline" pendingText="…" className="w-full">Voltar para “falta”</SubmitButton>
            </form>
          )}
          <form action={removeItemAction}>
            <input type="hidden" name="id" value={item.id} />
            <SubmitButton variant="ghost" pendingText="…" className="w-full text-danger">Remover item</SubmitButton>
          </form>
        </div>
      </details>
    </li>
  );
}
