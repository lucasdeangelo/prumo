import "server-only";

import { notFound, redirect } from "next/navigation";

import {
  debitCandidates,
  getList,
  getPlan,
  linkTargets,
  loadLists,
  loadPurchasesHome,
  otherOpenLists,
  previewLink,
  purchaseCtx,
  type ListItem,
  type PlanLink,
} from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { requireUser } from "@/lib/auth/session";
import { daysBetween, formatDayShort, instantToDate, monthBounds, monthOf, todayIn } from "@/lib/domain/dates";
import {
  cheapest,
  itemDetail,
  listTotals,
  lowestByDay,
  nextDayOfMonth,
  PLAN_KIND_ONE,
  PLAN_KINDS,
  plannedForMonth,
  priceChange,
  priceRange,
  readyMonth,
  WEEKDAY_LABEL,
  weekOfMonth,
  weekStart,
  type PlanKind,
} from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

import { person } from "./shared";

// The same data the web Compras pages render (app/(app)/purchases), computed here so the app
// only draws. Every read goes through lib/application/purchases.ts, which checks access.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ctxNow() {
  const { user } = await requireUser();
  return purchaseCtx(user.id, await currentSpace());
}

function orNotFound<T>(promise: Promise<T>): Promise<T> {
  return promise.catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
}

function ago(iso: string | null): string | null {
  if (!iso) return null;
  const hours = Math.round((Date.now() - new Date(iso).getTime()) / 3600_000);
  if (hours < 1) return "agora há pouco";
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

function coupleView(ctx: Awaited<ReturnType<typeof purchaseCtx>>) {
  const h = ctx.household;
  return {
    space: ctx.space,
    me: h ? person(h.me) : null,
    partner: h?.partner ? person(h.partner) : null,
  };
}

const linkView = (l: PlanLink) => ({
  id: l.id,
  planId: l.plan_id,
  url: l.url,
  store: l.store,
  title: l.title,
  imageUrl: l.image_url,
  priceCents: l.price_cents,
  priceNote: l.price_note,
  details: l.details,
  checkFailed: Boolean(l.check_failed_at),
});
export type LinkView = ReturnType<typeof linkView>;

// ---------- /purchases ----------

export async function home(_: Record<string, string>, search: Record<string, string>) {
  const ctx = await ctxNow();
  const today = todayIn();
  const month = monthOf(today);
  const { start, end } = monthBounds(month);
  const h = await loadPurchasesHome(ctx, today);
  const nosso = ctx.space === "nosso";
  const planned = plannedForMonth(h.plans, h.reserve?.monthly_cents ?? null, month);
  const bought = h.charges.filter((c) => c.charged_on >= start && c.charged_on <= end).reduce((s, c) => s + c.amount_cents, 0);
  const filter = PLAN_KINDS.includes(search.tipo as PlanKind) ? (search.tipo as PlanKind) : null;
  const linksOf = (id: string) => h.links.filter((l) => l.plan_id === id);
  const chargesOf = (id: string) => h.charges.filter((c) => c.plan_id === id);
  const savedOf = (id: string) => h.savings.filter((s) => s.plan_id === id).reduce((sum, s) => sum + s.amount_cents, 0);
  const of = (kind: PlanKind) => h.plans.filter((p) => p.kind === kind);
  const openMarket = h.lists.find((l) => l.kind === "market" && l.status === "open") ?? null;
  const openDiverse = h.lists.filter((l) => l.kind === "diverse" && l.status === "open");
  const { week, weeks } = weekOfMonth(today);

  const big = of("big").map((plan) => {
    const links = linksOf(plan.id);
    const saved = savedOf(plan.id);
    const best = cheapest(links);
    const range = plan.mode === "type" ? priceRange(links, plan.budget_cents) : null;
    const goal = plan.budget_cents ?? best?.price_cents ?? null;
    return {
      id: plan.id,
      name: plan.name,
      caption: plan.mode === "type" ? `Tipo de produto · ${links.length} ${links.length === 1 ? "modelo" : "modelos"}` : `Produto · ${links.length} ${links.length === 1 ? "link salvo" : "links salvos"}`,
      priceMin: range && range.count > 1 ? range.min : null,
      priceMax: range && range.count > 1 ? range.max : null,
      priceCents: best?.price_cents ?? goal,
      changeCents: plan.mode === "product" ? priceChange(h.prices.filter((p) => links.some((l) => l.id === p.link_id)), today) : null,
      savedCents: saved,
      goalCents: goal,
      ready: goal ? readyMonth(goal - saved, plan.monthly_saving_cents, today) : null,
      monthlyCents: plan.monthly_saving_cents,
    };
  });

  const fixed = of("fixed").map((plan) => {
    const paid = chargesOf(plan.id).filter((c) => c.charged_on >= start && c.charged_on <= end).reduce((s, c) => s + c.amount_cents, 0);
    const next = plan.day_of_month ? nextDayOfMonth(today, plan.day_of_month) : null;
    const links = linksOf(plan.id).length;
    return {
      id: plan.id,
      name: plan.name,
      caption: [plan.day_of_month ? `Dia ${String(plan.day_of_month).padStart(2, "0")}` : null, plan.category, links ? `${links} ${links === 1 ? "link" : "links"}` : null].filter(Boolean).join(" · "),
      paidCents: paid,
      budgetCents: plan.budget_cents ?? 0,
      inDays: next ? daysBetween(today, next) : null,
    };
  });

  const weekly = of("weekly").map((plan) => {
    const charges = chargesOf(plan.id);
    const thisWeek = charges.filter((c) => c.charged_on >= weekStart(today) && c.charged_on <= today);
    const last = charges[0] ?? null;
    return {
      id: plan.id,
      name: plan.name,
      weekCents: thisWeek.reduce((s, c) => s + c.amount_cents, 0),
      last: last && !thisWeek.length
        ? { label: `${WEEKDAY_LABEL[new Date(`${last.charged_on}T00:00:00Z`).getUTCDay()]}, ${formatDayShort(last.charged_on)}`, cents: last.amount_cents, diffCents: plan.budget_cents ? plan.budget_cents - last.amount_cents : null }
        : null,
      budgetCents: plan.budget_cents ?? 0,
    };
  });

  const unforeseen = of("unforeseen").map((plan) => {
    const links = linksOf(plan.id);
    return {
      id: plan.id,
      name: plan.name,
      caption: [plan.category, links.length ? `${links.length} ${links.length === 1 ? "link" : "links"}${links.length > 1 ? " · menor preço" : ""}` : null].filter(Boolean).join(" · ") || "Sem link ainda",
      cents: cheapest(links)?.price_cents ?? plan.budget_cents ?? 0,
    };
  });
  const costs = unforeseen.map((p) => p.cents);
  const reserve = h.reserve
    ? {
        balanceCents: h.reserve.balance_cents,
        targetCents: h.reserve.target_cents,
        monthlyCents: h.reserve.monthly_cents,
        covers: costs.length ? costs.every((c) => c <= h.reserve!.balance_cents) : null,
      }
    : null;

  return {
    ...coupleView(ctx),
    nosso,
    filter,
    monthName: new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`)),
    planned,
    boughtCents: bought,
    counts: { big: big.length, fixed: fixed.length, weekly: weekly.length, unforeseen: unforeseen.length },
    week,
    weeks,
    market: openMarket ? { id: openMarket.id, name: openMarket.name, count: openMarket.items.length, estimateCents: listTotals(openMarket.items).estimateCents } : null,
    diverse: openDiverse.map((l) => ({ id: l.id, name: l.name })),
    big,
    fixed,
    weekly,
    unforeseen,
    reserve,
  };
}

// ---------- /purchases/new and /purchases/:id/edit ----------

export async function newPlan(_: Record<string, string>, search: Record<string, string>) {
  const ctx = await ctxNow();
  const kind = PLAN_KINDS.includes(search.tipo as PlanKind) ? (search.tipo as PlanKind) : null;
  const price = Number(search.linkPrice);
  const link = search.link?.startsWith("http") && search.linkTitle
    ? {
        url: search.link,
        title: search.linkTitle.slice(0, 160),
        priceCents: Number.isSafeInteger(price) && price > 0 ? price : null,
        store: (search.linkStore ?? "").slice(0, 60),
        image: search.linkImage?.startsWith("https://") ? search.linkImage : null,
      }
    : null;
  return { partnerName: ctx.household?.partner?.name ?? null, space: ctx.space, today: todayIn(), kind: kind ?? (link ? "big" : null), link };
}

export async function editPlan({ id }: Record<string, string>) {
  if (!UUID.test(id)) notFound();
  const ctx = await ctxNow();
  const { plan, savings } = await orNotFound(getPlan(ctx, id));
  return {
    today: todayIn(),
    savedCents: savings.reduce((s, x) => s + x.amount_cents, 0),
    plan: {
      id: plan.id,
      space: plan.space,
      kind: plan.kind,
      name: plan.name,
      mode: plan.mode,
      category: plan.category,
      budgetCents: plan.budget_cents,
      monthlySavingCents: plan.monthly_saving_cents,
      dayOfMonth: plan.day_of_month,
      weekday: plan.weekday,
      requirements: plan.requirements,
      alertBelowCents: plan.alert_below_cents,
    },
  };
}

// ---------- /purchases/:id ----------

export async function plan({ id }: Record<string, string>) {
  if (!UUID.test(id)) notFound();
  const ctx = await ctxNow();
  const { plan: p, links, savings, charges, prices } = await orNotFound(getPlan(ctx, id));
  const today = todayIn();
  const sorted = [...links].sort((a, b) => (a.price_cents ?? Infinity) - (b.price_cents ?? Infinity));
  const best = cheapest(links);
  const chosen = links.find((l) => l.id === p.chosen_link_id) ?? null;
  const saved = savings.reduce((s, x) => s + x.amount_cents, 0);
  const goal = p.kind === "big" ? (chosen?.price_cents ?? (p.mode === "type" ? p.budget_cents : best?.price_cents ?? p.budget_cents)) : null;
  const shopping = p.kind === "big" || p.kind === "unforeseen";
  const people = [ctx.household?.me, ctx.household?.partner].filter(Boolean) as NonNullable<typeof ctx.household>["me"][];
  const ours = p.space === "nosso";

  let routine = null;
  if (p.kind === "fixed" || p.kind === "weekly") {
    const { start, end } = monthBounds(monthOf(today));
    const spent = charges.filter((c) => c.charged_on >= start && c.charged_on <= end).reduce((s, c) => s + c.amount_cents, 0);
    const target = p.kind === "fixed" && p.day_of_month ? nextDayOfMonth(start, p.day_of_month) : today;
    const candidates = p.status === "active" ? await debitCandidates(ctx, { date: target, cents: p.budget_cents, merchantHint: null }) : [];
    routine = {
      caption: `${p.kind === "fixed" ? `Todo mês${p.day_of_month ? `, dia ${String(p.day_of_month).padStart(2, "0")}` : ""}` : `Toda semana${p.weekday !== null ? `, ${WEEKDAY_LABEL[p.weekday].toLowerCase()}` : ""}`}${p.category ? ` · ${p.category}` : ""}`,
      per: p.kind === "fixed" ? "por mês" : "por semana",
      budgetCents: p.budget_cents ?? 0,
      spentCents: spent,
      diffCents: p.kind === "fixed" && p.budget_cents && spent ? p.budget_cents - spent : null,
      charges: charges.map((c) => ({ id: c.id, merchant: c.merchant ?? "Débito", date: c.charged_on, cents: c.amount_cents, withList: Boolean(c.list_id), mine: c.user_id === ctx.userId })),
      candidates: candidates.map((d) => ({ id: d.id, merchant: d.merchant ?? "Débito", date: d.transaction_date, cents: d.amount_cents })),
      eachOwn: Boolean(ctx.household?.partner && ours),
    };
  }

  const series = lowestByDay(prices);
  const range = p.mode === "type" ? priceRange(links, p.budget_cents) : null;
  return {
    id: p.id,
    name: p.name,
    subtitle: `${p.kind === "big" ? "Compra grande" : PLAN_KIND_ONE[p.kind]}${p.mode === "type" ? " · tipo de produto" : ""} · ${ours ? "Nosso" : "Meu"}${p.status === "bought" ? " · comprado" : p.status === "archived" ? " · arquivado" : ""}`,
    kind: p.kind,
    mode: p.mode,
    ours,
    active: p.status === "active",
    shopping,
    links: sorted.map(linkView),
    cheapestId: best?.id ?? null,
    chosenId: p.chosen_link_id,
    ceilingCents: p.mode === "type" ? p.budget_cents : null,
    requirements: p.requirements,
    alertCents: p.alert_below_cents,
    product: shopping && p.mode === "product"
      ? {
          changeCents: priceChange(prices, today),
          checkedAgo: ago(links.map((l) => l.last_checked_at).filter(Boolean).sort().pop() ?? null),
          series: series.map((s) => ({ date: s.checked_on, label: formatDayShort(s.checked_on), cents: s.price_cents })),
        }
      : null,
    range: range ? { min: range.min, max: range.max, count: range.count, fits: range.fits } : null,
    saving: p.kind === "big" && goal
      ? {
          goalCents: goal,
          savedCents: saved,
          monthlyCents: p.monthly_saving_cents,
          ready: readyMonth(goal - saved, p.monthly_saving_cents, today),
          people: ours ? people.map((m) => ({ ...person(m), cents: savings.filter((s) => s.user_id === m.userId).reduce((sum, s) => sum + s.amount_cents, 0) })) : [],
        }
      : null,
    routine,
  };
}

// ---------- /purchases/:id/links/:linkId ----------

export async function editLink({ id, linkId }: Record<string, string>) {
  if (!UUID.test(id) || !UUID.test(linkId)) notFound();
  const ctx = await ctxNow();
  const { plan: p, links } = await orNotFound(getPlan(ctx, id));
  const link = links.find((l) => l.id === linkId);
  if (!link) notFound();
  return { planId: p.id, planName: p.name, link: linkView(link) };
}

// ---------- /purchases/link ----------

export async function saveLink(_: Record<string, string>, search: Record<string, string>) {
  const plano = UUID.test(search.plano ?? "") ? search.plano : null;
  if (!search.url) return { stage: "ask" as const, plano, error: search.erro ? "Cole um link de produto, começando com https://" : null };
  const ctx = await ctxNow();
  let preview;
  try {
    preview = await previewLink(search.url);
  } catch (error) {
    return { stage: "error" as const, plano, error: error instanceof DomainError ? error.message : "Não conseguimos abrir esse link." };
  }
  // Plans of both spaces: the link goes wherever the plan is, whichever space is open now.
  const spaces = ctx.household?.partner ? ([ctx.space, ctx.space === "meu" ? "nosso" : "meu"] as const) : (["meu"] as const);
  const loaded = await Promise.all(spaces.map(async (space) => {
    const c = { ...ctx, space };
    const [plans, h] = await Promise.all([linkTargets(c), loadPurchasesHome(c, todayIn())]);
    return plans.map((p) => {
      const links = h.links.filter((l) => l.plan_id === p.id);
      return { id: p.id, name: p.name, mode: p.mode, kind: p.kind, links: links.length, cheapestCents: cheapest(links)?.price_cents ?? null, space: ctx.household?.partner ? space : null };
    });
  }));
  const targets = loaded.flat();
  if (plano) targets.sort((a, b) => (a.id === plano ? -1 : b.id === plano ? 1 : 0));
  return { stage: "preview" as const, plano, preview, targets };
}

// ---------- /purchases/reserve ----------

export async function reserve() {
  const ctx = await ctxNow();
  const { reserve: r } = await loadPurchasesHome(ctx, todayIn());
  return { space: ctx.space, balanceCents: r?.balance_cents ?? 0, targetCents: r?.target_cents ?? null, monthlyCents: r?.monthly_cents ?? null };
}

// ---------- /purchases/lists ----------

export async function lists() {
  const ctx = await ctxNow();
  const [all, plans] = await Promise.all([loadLists(ctx), linkTargets(ctx, ["fixed", "weekly", "big", "unforeseen"])]);
  const planName = new Map(plans.map((p) => [p.id, p.name]));
  const partnerName = ctx.household?.partner?.name ?? "seu par";
  const market = all.filter((l) => l.kind === "market");
  return {
    ...coupleView(ctx),
    open: market.filter((l) => l.status === "open").map((l) => {
      const t = listTotals(l.items);
      const cart = l.items.filter((i) => i.status === "cart").length;
      return { id: l.id, name: l.name, caption: `${t.count} ${t.count === 1 ? "item" : "itens"}${l.plan_id && planName.get(l.plan_id) ? ` · plano ${planName.get(l.plan_id)}` : ""}${cart ? ` · ${cart} no carrinho agora` : ""}`, cents: t.estimateCents };
    }),
    done: market.filter((l) => l.status === "done").slice(0, 6).map((l) => ({
      id: l.id,
      name: l.name,
      caption: `${l.transaction_id ? "Ligada ao débito" : "Concluída"}${l.done_at ? ` em ${formatDayShort(instantToDate(l.done_at))}` : ""} · ${l.items.length} ${l.items.length === 1 ? "item" : "itens"}`,
      cents: l.paid_cents,
    })),
    diverse: all.filter((l) => l.kind === "diverse").map((l) => {
      const t = listTotals(l.items);
      const done = l.items.filter((i) => i.status !== "todo").length;
      return {
        id: l.id,
        name: l.name,
        caption: `${done} de ${t.count} itens${t.gifts ? ` · ${t.gifts} ${t.gifts === 1 ? "presente" : "presentes"}` : ""}${l.hidden_from ? ` · escondida de ${partnerName}` : ""}`,
        spentCents: l.items.filter((i) => i.status === "bought").reduce((s, i) => s + (i.price_cents ?? i.estimate_cents ?? 0), 0),
        budgetCents: l.budget_cents,
        surprise: Boolean(l.hidden_from),
      };
    }),
  };
}

export async function newList(_: Record<string, string>, search: Record<string, string>) {
  const ctx = await ctxNow();
  const plans = await linkTargets(ctx, ["fixed", "weekly"]);
  return { kind: search.tipo === "diversa" ? ("diverse" as const) : ("market" as const), partnerName: ctx.household?.partner?.name ?? null, space: ctx.space, plans: plans.map((p) => ({ id: p.id, name: p.name })) };
}

const itemView = (i: ListItem, people: Map<string, ReturnType<typeof person>>) => {
  const buyer = i.bought_by ? people.get(i.bought_by) ?? null : null;
  return {
    id: i.id,
    name: i.name,
    quantity: i.quantity,
    section: i.section,
    status: i.status,
    cents: i.price_cents ?? i.estimate_cents,
    url: i.url,
    buyer,
    detail: itemDetail(i, buyer?.name),
    // For "Editar item", which opens from this same data.
    estimateCents: i.estimate_cents,
    priceCents: i.price_cents,
    note: i.note,
    boughtBy: i.bought_by,
    on: i.bought_at ? instantToDate(i.bought_at) : null,
  };
};

export async function list({ id }: Record<string, string>) {
  if (!UUID.test(id)) notFound();
  const ctx = await ctxNow();
  const { list: l, items, plan: p } = await orNotFound(getList(ctx, id));
  const h = ctx.household;
  const people = new Map([h?.me, h?.partner].filter(Boolean).map((m) => [m!.userId, person(m!)]));
  const t = listTotals(items);
  const ours = l.space === "nosso";
  return {
    id: l.id,
    name: l.name,
    kind: l.kind,
    open: l.status === "open",
    ours,
    who: ours && h?.partner ? `${h.me.name} e ${h.partner.name} editam` : "Só você vê",
    hiddenFrom: l.hidden_from ? h?.partner?.name ?? "seu par" : null,
    note: l.note,
    plan: p ? { id: p.id, name: p.name, budgetCents: p.budget_cents } : null,
    budgetCents: l.budget_cents,
    paidCents: l.paid_cents,
    doneOn: l.done_at ? formatDayShort(instantToDate(l.done_at)) : null,
    totals: t,
    boughtCount: items.filter((i) => i.status === "bought").length,
    spentCents: items.filter((i) => i.status === "bought").reduce((s, i) => s + (i.price_cents ?? i.estimate_cents ?? 0), 0),
    sections: [...new Set(items.map((i) => i.section).filter(Boolean) as string[])],
    items: items.map((i) => itemView(i, people)),
    people: (ours && h?.partner ? [h.me, h.partner] : []).map((m) => ({ value: m.userId, label: m.name })),
    today: todayIn(),
  };
}

export async function listDebit({ id }: Record<string, string>) {
  if (!UUID.test(id)) notFound();
  const ctx = await ctxNow();
  const { list: l, items, plan: p } = await orNotFound(getList(ctx, id));
  if (l.status === "done") redirect(`/purchases/lists/${l.id}`);
  const t = listTotals(items);
  const estimate = t.doneCents || t.estimateCents;
  const [debits, others] = await Promise.all([debitCandidates(ctx, { date: todayIn(), cents: estimate, merchantHint: null }), otherOpenLists(ctx, l)]);
  return {
    listId: l.id,
    name: l.name,
    planName: p?.name ?? null,
    estimateCents: estimate,
    debits: debits.map((d) => ({ id: d.id, merchant: d.merchant ?? "Débito", date: d.transaction_date, dateLabel: formatDayShort(d.transaction_date), cents: d.amount_cents })),
    leftovers: items.filter((i) => i.status === "todo").map((i) => ({ id: i.id, name: i.name })),
    targets: others.map((o) => ({ id: o.id, name: o.name })),
  };
}
