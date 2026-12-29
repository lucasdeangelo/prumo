import "server-only";

import { addDays, dateToInstant, instantToDate, monthBounds, todayIn } from "@/lib/domain/dates";
import { formatBRL } from "@/lib/domain/money";
import { cleanProductUrl, rankDebits, storeName, type PlanKind, type ProductPreview } from "@/lib/domain/purchases";
import { fetchProductPreview } from "@/lib/integrations/product-page";
import { createAdminClient } from "@/lib/supabase/admin";

import { getHousehold, type Household } from "./household";
import { notify } from "./plans";
import { DomainError } from "./transactions";

// Compras: plans, product links, savings, the imprevistos reserve and shopping lists.
// Every read and write runs on the server with the service role, so access is checked here:
// a "meu" row belongs to its owner, a "nosso" row to both members of the household, and a list
// in modo surpresa is never returned to the person it is hidden from.

export type Space = "meu" | "nosso";

export type Plan = {
  id: string;
  owner_id: string;
  household_id: string | null;
  space: Space;
  kind: PlanKind;
  name: string;
  mode: "product" | "type";
  category: string | null;
  budget_cents: number | null;
  monthly_saving_cents: number | null;
  day_of_month: number | null;
  weekday: number | null;
  alert_below_cents: number | null;
  requirements: string[];
  chosen_link_id: string | null;
  status: "active" | "bought" | "archived";
  bought_at: string | null;
  created_at: string;
};

export type PlanLink = {
  id: string;
  plan_id: string;
  url: string;
  store: string;
  title: string;
  image_url: string | null;
  price_cents: number | null;
  price_note: string | null;
  details: string | null;
  added_by: string;
  last_checked_at: string | null;
  check_failed_at: string | null;
  created_at: string;
};

export type Charge = { id: string; plan_id: string; list_id: string | null; user_id: string; transaction_id: string; amount_cents: number; charged_on: string; merchant: string | null };
export type Saving = { id: string; plan_id: string; user_id: string; amount_cents: number; saved_on: string };
export type Reserve = { id: string; balance_cents: number; target_cents: number | null; monthly_cents: number | null };

export type ShoppingList = {
  id: string;
  owner_id: string;
  household_id: string | null;
  space: Space;
  kind: "market" | "diverse";
  name: string;
  note: string | null;
  plan_id: string | null;
  budget_cents: number | null;
  hidden_from: string | null;
  status: "open" | "done";
  transaction_user_id: string | null;
  transaction_id: string | null;
  paid_cents: number | null;
  done_at: string | null;
  created_at: string;
};

export type ListItem = {
  id: string;
  list_id: string;
  name: string;
  quantity: string | null;
  section: string | null;
  estimate_cents: number | null;
  url: string | null;
  note: string | null;
  status: "todo" | "cart" | "bought" | "gift";
  added_by: string;
  bought_by: string | null;
  bought_at: string | null;
  price_cents: number | null;
  position: number;
  updated_at: string;
};

const PLAN_COLUMNS = "id, owner_id, household_id, space, kind, name, mode, category, budget_cents, monthly_saving_cents, day_of_month, weekday, alert_below_cents, requirements, chosen_link_id, status, bought_at, created_at";
const LINK_COLUMNS = "id, plan_id, url, store, title, image_url, price_cents, price_note, details, added_by, last_checked_at, check_failed_at, created_at";
const LIST_COLUMNS = "id, owner_id, household_id, space, kind, name, note, plan_id, budget_cents, hidden_from, status, transaction_user_id, transaction_id, paid_cents, done_at, created_at";
const ITEM_COLUMNS = "id, list_id, name, quantity, section, estimate_cents, url, note, status, added_by, bought_by, bought_at, price_cents, position, updated_at";

export type Ctx = { userId: string; household: Household | null; space: Space };

/** The space actually used: Nosso only makes sense for someone in a couple. */
export async function purchaseCtx(userId: string, wanted: Space): Promise<Ctx> {
  const household = await getHousehold(userId);
  return { userId, household, space: household?.partner && wanted === "nosso" ? "nosso" : "meu" };
}

function inSpace<T extends { owner_id: string; household_id: string | null; space: Space }>(row: T, ctx: Ctx): boolean {
  return row.owner_id === ctx.userId || (row.space === "nosso" && row.household_id !== null && row.household_id === ctx.household?.id);
}

function visibleList(list: ShoppingList, ctx: Ctx): boolean {
  return inSpace(list, ctx) && (list.owner_id === ctx.userId || list.hidden_from !== ctx.userId);
}

function spaceColumns(ctx: Ctx, space: Space) {
  if (space === "nosso") {
    if (!ctx.household?.partner) throw new DomainError("Convide seu par para usar o espaço Nosso.");
    return { owner_id: ctx.userId, household_id: ctx.household.id, space: "nosso" as const };
  }
  return { owner_id: ctx.userId, household_id: null, space: "meu" as const };
}

function scopeQuery<Q>(query: Q, ctx: Ctx): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the builder's generic type is too deep to spell
  const q = query as any;
  return ctx.space === "nosso" ? q.eq("space", "nosso").eq("household_id", ctx.household!.id) : q.eq("space", "meu").eq("owner_id", ctx.userId);
}

/** Copy of a row without the embedded relations, so the plain shape goes on. */
function without<T extends object, K extends keyof T>(row: T, keys: K[]): Omit<T, K> {
  const copy = { ...row };
  for (const key of keys) delete copy[key];
  return copy;
}

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// ---------- Overview ----------

export async function loadPurchasesHome(ctx: Ctx, today: string) {
  const admin = createAdminClient();
  const { start, end } = monthBounds(today.slice(0, 7));
  // One round trip for the plans: links (with recent prices), charges and savings come embedded.
  const [{ data, error }, { data: reserveRows }, lists] = await Promise.all([
    scopeQuery(
      admin
        .from("purchase_plans")
        .select(
          `${PLAN_COLUMNS},
           links:purchase_links!purchase_links_plan_id_fkey(${LINK_COLUMNS}, prices:purchase_link_prices(link_id, checked_on, price_cents)),
           charges:purchase_charges(id, plan_id, list_id, user_id, transaction_id, amount_cents, charged_on, merchant),
           savings:purchase_savings(id, plan_id, user_id, amount_cents, saved_on)`,
        ),
      ctx,
    )
      .eq("status", "active")
      .gte("charges.charged_on", addDays(start, -7))
      .lte("charges.charged_on", end)
      .gte("links.prices.checked_on", addDays(today, -40))
      .order("created_at"),
    scopeQuery(admin.from("purchase_reserves").select("id, balance_cents, target_cents, monthly_cents"), ctx).limit(1),
    loadLists(ctx),
  ]);
  fail(error, "Falha ao carregar planos");
  type Price = { link_id: string; checked_on: string; price_cents: number };
  type Row = Plan & { links: Array<PlanLink & { prices: Price[] }>; charges: Charge[]; savings: Saving[] };
  const rows = (data ?? []) as unknown as Row[];
  const plans: Plan[] = rows.map((r) => without(r, ["links", "charges", "savings"]));
  const links: PlanLink[] = rows.flatMap((r) => r.links.map((l) => without(l, ["prices"])));
  // Price history is drawn only for "compra grande" plans.
  const prices = rows.filter((r) => r.kind === "big").flatMap((r) => r.links.flatMap((l) => l.prices));
  return {
    plans,
    links,
    charges: rows.flatMap((r) => r.charges),
    savings: rows.flatMap((r) => r.savings),
    prices,
    reserve: ((reserveRows ?? [])[0] ?? null) as Reserve | null,
    lists,
  };
}

// ---------- Plans ----------

export type PlanInput = {
  space: Space;
  kind: PlanKind;
  name: string;
  mode: "product" | "type";
  category: string | null;
  budgetCents: number | null;
  monthlySavingCents: number | null;
  dayOfMonth: number | null;
  weekday: number | null;
  requirements: string[];
};

function planRow(input: Omit<PlanInput, "space">) {
  return {
    kind: input.kind,
    name: input.name.trim(),
    mode: input.kind === "big" || input.kind === "unforeseen" ? input.mode : "product",
    category: input.category?.trim() || null,
    budget_cents: input.budgetCents,
    monthly_saving_cents: input.kind === "big" ? input.monthlySavingCents : null,
    day_of_month: input.kind === "fixed" ? input.dayOfMonth : null,
    weekday: input.kind === "weekly" ? input.weekday : null,
    requirements: input.mode === "type" ? input.requirements.slice(0, 12) : [],
  };
}

export async function createPlan(ctx: Ctx, input: PlanInput, firstLink?: ProductPreview & { url: string }): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("purchase_plans").insert({ ...spaceColumns(ctx, input.space), ...planRow(input) }).select("id").single();
  fail(error, "Falha ao criar plano");
  if (firstLink) await insertLink(ctx, data!.id as string, firstLink);
  return data!.id as string;
}

export async function getPlan(ctx: Ctx, id: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("purchase_plans").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  fail(error, "Falha ao carregar plano");
  const plan = data as Plan | null;
  if (!plan || !inSpace(plan, ctx)) throw new DomainError("Plano não encontrado.");
  const [links, savings, charges, prices] = await Promise.all([
    admin.from("purchase_links").select(LINK_COLUMNS).eq("plan_id", id).order("created_at").then((r) => (r.data ?? []) as PlanLink[]),
    admin.from("purchase_savings").select("id, plan_id, user_id, amount_cents, saved_on").eq("plan_id", id).order("saved_on").then((r) => (r.data ?? []) as Saving[]),
    admin.from("purchase_charges").select("id, plan_id, list_id, user_id, transaction_id, amount_cents, charged_on, merchant").eq("plan_id", id).order("charged_on", { ascending: false }).limit(24).then((r) => (r.data ?? []) as Charge[]),
    admin.from("purchase_link_prices").select("link_id, checked_on, price_cents, purchase_links!inner(plan_id)").eq("purchase_links.plan_id", id).gte("checked_on", addDays(todayIn(), -90)).order("checked_on").then((r) => (r.data ?? []) as Array<{ link_id: string; checked_on: string; price_cents: number }>),
  ]);
  return { plan, links, savings, charges, prices };
}

async function ownPlan(ctx: Ctx, id: string): Promise<Plan> {
  const { data } = await createAdminClient().from("purchase_plans").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  const plan = data as Plan | null;
  if (!plan || !inSpace(plan, ctx)) throw new DomainError("Plano não encontrado.");
  return plan;
}

export async function updatePlan(ctx: Ctx, id: string, input: Omit<PlanInput, "space"> & { alertBelowCents: number | null }) {
  const plan = await ownPlan(ctx, id);
  const { error } = await createAdminClient()
    .from("purchase_plans")
    .update({ ...planRow({ ...input, kind: plan.kind }), alert_below_cents: input.alertBelowCents })
    .eq("id", id);
  fail(error, "Falha ao salvar plano");
}

export async function setPlanStatus(ctx: Ctx, id: string, status: "active" | "bought" | "archived") {
  await ownPlan(ctx, id);
  const { error } = await createAdminClient()
    .from("purchase_plans")
    .update({ status, bought_at: status === "bought" ? new Date().toISOString() : null })
    .eq("id", id);
  fail(error, "Falha ao atualizar plano");
}

export async function chooseLink(ctx: Ctx, planId: string, linkId: string | null) {
  await ownPlan(ctx, planId);
  if (linkId) {
    const { data } = await createAdminClient().from("purchase_links").select("id").eq("id", linkId).eq("plan_id", planId).maybeSingle();
    if (!data) throw new DomainError("Link não encontrado.");
  }
  const { error } = await createAdminClient().from("purchase_plans").update({ chosen_link_id: linkId }).eq("id", planId);
  fail(error, "Falha ao escolher modelo");
}

export async function addSaving(ctx: Ctx, planId: string, amountCents: number) {
  const plan = await ownPlan(ctx, planId);
  if (plan.kind !== "big") throw new DomainError("Só compras grandes juntam dinheiro.");
  const { error } = await createAdminClient().from("purchase_savings").insert({ plan_id: planId, user_id: ctx.userId, amount_cents: amountCents, saved_on: todayIn() });
  fail(error, "Falha ao guardar");
}

// ---------- Links ----------

export type LinkPreview = { url: string; title: string | null; imageUrl: string | null; priceCents: number | null; store: string; fetched: boolean };

/** What a pasted link says about the product. When the store does not answer, the person types it. */
export async function previewLink(raw: string): Promise<LinkPreview> {
  const url = cleanProductUrl(raw);
  if (!url) throw new DomainError("Cole um link de produto, começando com https://");
  const result = await fetchProductPreview(url);
  if (!result.ok) {
    if (result.reason === "blocked") throw new DomainError("Esse endereço não pode ser aberto pelo Prumo.");
    return { url, title: null, imageUrl: null, priceCents: null, store: storeName(url), fetched: false };
  }
  return { url, ...result.preview, fetched: true };
}

async function insertLink(ctx: Ctx, planId: string, link: { url: string; title: string | null; imageUrl: string | null; priceCents: number | null; store: string; priceNote?: string | null; details?: string | null }) {
  const url = cleanProductUrl(link.url);
  if (!url) throw new DomainError("Link inválido.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("purchase_links")
    .insert({
      plan_id: planId,
      url,
      store: (link.store || storeName(url)).slice(0, 60),
      title: (link.title?.trim() || storeName(url)).slice(0, 160),
      image_url: link.imageUrl,
      price_cents: link.priceCents,
      price_note: link.priceNote?.trim() || null,
      details: link.details?.trim() || null,
      added_by: ctx.userId,
      last_checked_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error?.code === "23505") throw new DomainError("Esse link já está salvo neste plano.");
  fail(error, "Falha ao salvar link");
  if (link.priceCents) await admin.from("purchase_link_prices").upsert({ link_id: data!.id, checked_on: todayIn(), price_cents: link.priceCents });
  return data!.id as string;
}

export async function addLink(ctx: Ctx, planId: string, link: Parameters<typeof insertLink>[2]) {
  await ownPlan(ctx, planId);
  return insertLink(ctx, planId, link);
}

async function ownLink(ctx: Ctx, linkId: string): Promise<PlanLink> {
  const { data } = await createAdminClient().from("purchase_links").select(LINK_COLUMNS).eq("id", linkId).maybeSingle();
  const link = data as PlanLink | null;
  if (!link) throw new DomainError("Link não encontrado.");
  await ownPlan(ctx, link.plan_id);
  return link;
}

export async function updateLink(ctx: Ctx, linkId: string, input: { title: string; priceCents: number | null; priceNote: string | null; details: string | null }) {
  const link = await ownLink(ctx, linkId);
  const admin = createAdminClient();
  const { error } = await admin
    .from("purchase_links")
    .update({ title: input.title.trim().slice(0, 160), price_cents: input.priceCents, price_note: input.priceNote?.trim() || null, details: input.details?.trim() || null })
    .eq("id", link.id);
  fail(error, "Falha ao salvar link");
  if (input.priceCents && input.priceCents !== link.price_cents) await admin.from("purchase_link_prices").upsert({ link_id: link.id, checked_on: todayIn(), price_cents: input.priceCents });
  return link.plan_id;
}

export async function removeLink(ctx: Ctx, linkId: string) {
  const link = await ownLink(ctx, linkId);
  const { error } = await createAdminClient().from("purchase_links").delete().eq("id", link.id);
  fail(error, "Falha ao remover link");
  return link.plan_id;
}

/** Plans of the current space a pasted link can go to (to offer "Mesmo produto" / "tipo de produto"). */
export async function linkTargets(ctx: Ctx, kinds: PlanKind[] = ["big", "unforeseen", "fixed"]) {
  const { data } = await scopeQuery(createAdminClient().from("purchase_plans").select(PLAN_COLUMNS), ctx).eq("status", "active").in("kind", kinds).order("created_at", { ascending: false });
  return (data ?? []) as Plan[];
}

/**
 * Daily price check (cron): links of active plans not checked in the last 20 hours, oldest first.
 * A new lowest price under the plan's alert notifies its people once per day and link.
 */
export async function refreshDuePrices(limit = 30) {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 20 * 3600_000).toISOString();
  const { data } = await admin
    .from("purchase_links")
    .select(`${LINK_COLUMNS}, purchase_plans!inner(id, name, status, owner_id, household_id, space, alert_below_cents)`)
    .eq("purchase_plans.status", "active")
    .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  const today = todayIn();
  let checked = 0;
  let alerts = 0;
  for (const row of (data ?? []) as unknown as Array<PlanLink & { purchase_plans: Pick<Plan, "id" | "name" | "status" | "owner_id" | "household_id" | "space" | "alert_below_cents"> }>) {
    const result = await fetchProductPreview(row.url);
    const now = new Date().toISOString();
    if (!result.ok || !result.preview.priceCents) {
      await admin.from("purchase_links").update({ last_checked_at: now, check_failed_at: now }).eq("id", row.id);
      continue;
    }
    checked += 1;
    const price = result.preview.priceCents;
    await admin.from("purchase_links").update({ price_cents: price, last_checked_at: now, check_failed_at: null }).eq("id", row.id);
    await admin.from("purchase_link_prices").upsert({ link_id: row.id, checked_on: today, price_cents: price });
    const plan = row.purchase_plans;
    const alert = plan.alert_below_cents;
    if (alert && price <= alert && (row.price_cents ?? Infinity) > alert) {
      let people = [plan.owner_id];
      if (plan.space === "nosso" && plan.household_id) {
        const { data: members } = await admin.from("household_members").select("user_id").eq("household_id", plan.household_id);
        people = (members ?? []).map((m) => m.user_id as string);
      }
      await notify(people, "purchase_price_drop", `${plan.name}: ${formatBRL(price)} na ${row.store}, abaixo de ${formatBRL(alert)}.`, `price:${row.id}:${today}`);
      alerts += 1;
    }
  }
  return { checked, alerts };
}

// ---------- Charges (debits that paid for a plan) ----------

type TxRow = { id: string; amount_cents: number; transaction_date: string; user_description: string | null; merchant: string | null; provider_description: string | null };

/** My recent debits not linked to any plan yet, best matches for the target first. */
export async function debitCandidates(ctx: Ctx, target: { date: string; cents: number | null; merchantHint?: string | null }) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("transactions")
    .select("id, amount_cents, transaction_date, user_description, merchant, provider_description")
    .eq("user_id", ctx.userId)
    .eq("type", "debit")
    .is("deleted_at", null)
    .gte("transaction_date", addDays(target.date, -21))
    .lte("transaction_date", addDays(target.date, 21))
    .order("transaction_date", { ascending: false })
    .limit(300);
  fail(error, "Falha ao buscar débitos");
  const rows = (data ?? []) as TxRow[];
  const { data: used } = rows.length ? await admin.from("purchase_charges").select("transaction_id").in("transaction_id", rows.map((r) => r.id)) : { data: [] };
  const taken = new Set((used ?? []).map((u) => u.transaction_id as string));
  const debits = rows.filter((r) => !taken.has(r.id)).map((r) => ({ id: r.id, amount_cents: r.amount_cents, transaction_date: r.transaction_date, merchant: r.user_description ?? r.merchant ?? r.provider_description }));
  return rankDebits(debits, target, 6);
}

async function myDebit(ctx: Ctx, transactionId: string) {
  const { data } = await createAdminClient()
    .from("transactions")
    .select("id, user_id, type, amount_cents, transaction_date, user_description, merchant, provider_description")
    .eq("id", transactionId)
    .eq("user_id", ctx.userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data || data.type !== "debit") throw new DomainError("Débito não encontrado.");
  return data as TxRow & { user_id: string };
}

export async function linkCharge(ctx: Ctx, planId: string, transactionId: string, listId: string | null = null) {
  await ownPlan(ctx, planId);
  const tx = await myDebit(ctx, transactionId);
  const { error } = await createAdminClient().from("purchase_charges").insert({
    plan_id: planId,
    list_id: listId,
    user_id: ctx.userId,
    transaction_id: tx.id,
    amount_cents: tx.amount_cents,
    charged_on: tx.transaction_date,
    merchant: (tx.user_description ?? tx.merchant ?? tx.provider_description)?.slice(0, 120) ?? null,
  });
  if (error?.code === "23505") throw new DomainError("Esse débito já está ligado a um plano.");
  fail(error, "Falha ao ligar débito");
}

export async function unlinkCharge(ctx: Ctx, chargeId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("purchase_charges").select("id, plan_id, user_id").eq("id", chargeId).maybeSingle();
  if (!data) throw new DomainError("Débito não encontrado.");
  await ownPlan(ctx, data.plan_id as string);
  if (data.user_id !== ctx.userId) throw new DomainError("Só quem ligou o débito pode desligar.");
  const { error } = await admin.from("purchase_charges").delete().eq("id", chargeId);
  fail(error, "Falha ao desligar débito");
  return data.plan_id as string;
}

// ---------- Reserve for imprevistos ----------

export async function saveReserve(ctx: Ctx, input: { balanceCents: number; targetCents: number | null; monthlyCents: number | null }) {
  const admin = createAdminClient();
  const { data: existing } = await scopeQuery(admin.from("purchase_reserves").select("id"), ctx).maybeSingle();
  const values = { balance_cents: input.balanceCents, target_cents: input.targetCents, monthly_cents: input.monthlyCents, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await admin.from("purchase_reserves").update(values).eq("id", existing.id)
    : await admin.from("purchase_reserves").insert({ ...spaceColumns(ctx, ctx.space), ...values });
  fail(error, "Falha ao salvar reserva");
}

// ---------- Shopping lists ----------

export async function loadLists(ctx: Ctx) {
  const admin = createAdminClient();
  // One round trip: each list with its items' totals embedded.
  const { data, error } = await scopeQuery(admin.from("shopping_lists").select(`${LIST_COLUMNS}, items:shopping_list_items(status, estimate_cents, price_cents)`), ctx)
    .order("created_at", { ascending: false })
    .limit(60);
  fail(error, "Falha ao carregar listas");
  type Row = ShoppingList & { items: Array<Pick<ListItem, "status" | "estimate_cents" | "price_cents">> };
  return ((data ?? []) as unknown as Row[]).filter((l) => visibleList(l, ctx));
}

export async function createList(ctx: Ctx, input: { space: Space; kind: "market" | "diverse"; name: string; planId: string | null; budgetCents: number | null; note: string | null; surprise: boolean }) {
  const columns = spaceColumns(ctx, input.space);
  if (input.planId) await ownPlan(ctx, input.planId);
  const hiddenFrom = input.surprise && columns.space === "nosso" ? ctx.household?.partner?.userId ?? null : null;
  const { data, error } = await createAdminClient()
    .from("shopping_lists")
    .insert({ ...columns, kind: input.kind, name: input.name.trim(), plan_id: input.planId, budget_cents: input.budgetCents, note: input.note?.trim() || null, hidden_from: hiddenFrom })
    .select("id")
    .single();
  fail(error, "Falha ao criar lista");
  return data!.id as string;
}

async function ownList(ctx: Ctx, id: string): Promise<ShoppingList> {
  const { data } = await createAdminClient().from("shopping_lists").select(LIST_COLUMNS).eq("id", id).maybeSingle();
  const list = data as ShoppingList | null;
  if (!list || !visibleList(list, ctx)) throw new DomainError("Lista não encontrada.");
  return list;
}

export async function getList(ctx: Ctx, id: string) {
  const list = await ownList(ctx, id);
  const admin = createAdminClient();
  const [{ data: items }, plan] = await Promise.all([
    admin.from("shopping_list_items").select(ITEM_COLUMNS).eq("list_id", id).order("position").order("created_at"),
    list.plan_id ? admin.from("purchase_plans").select(PLAN_COLUMNS).eq("id", list.plan_id).maybeSingle().then((r) => r.data as Plan | null) : Promise.resolve(null),
  ]);
  return { list, items: (items ?? []) as ListItem[], plan };
}

export async function addItem(ctx: Ctx, listId: string, input: { name: string; quantity: string | null; section: string | null; estimateCents: number | null; url: string | null }) {
  await ownList(ctx, listId);
  const admin = createAdminClient();
  const { data: last } = await admin.from("shopping_list_items").select("position").eq("list_id", listId).order("position", { ascending: false }).limit(1).maybeSingle();
  const url = input.url ? cleanProductUrl(input.url) : null;
  const { error } = await admin.from("shopping_list_items").insert({
    list_id: listId,
    name: input.name.trim().slice(0, 120),
    quantity: input.quantity?.trim() || null,
    section: input.section?.trim() || null,
    estimate_cents: input.estimateCents,
    url,
    added_by: ctx.userId,
    position: ((last?.position as number | undefined) ?? 0) + 1,
  });
  fail(error, "Falha ao adicionar item");
}

async function ownItem(ctx: Ctx, itemId: string) {
  const { data } = await createAdminClient().from("shopping_list_items").select(ITEM_COLUMNS).eq("id", itemId).maybeSingle();
  if (!data) throw new DomainError("Item não encontrado.");
  const list = await ownList(ctx, data.list_id as string);
  return { item: data as ListItem, list };
}

export async function setItemStatus(ctx: Ctx, itemId: string, status: ListItem["status"], extra: { priceCents?: number | null; note?: string | null } = {}) {
  const { item, list } = await ownItem(ctx, itemId);
  if (list.kind === "market" && status === "gift") throw new DomainError("Itens de mercado não são presentes.");
  const bought = status === "bought" || status === "cart" || status === "gift";
  const { error } = await createAdminClient()
    .from("shopping_list_items")
    .update({
      status,
      bought_by: bought ? ctx.userId : null,
      bought_at: bought ? new Date().toISOString() : null,
      ...(extra.priceCents !== undefined ? { price_cents: extra.priceCents } : {}),
      ...(extra.note !== undefined ? { note: extra.note?.trim() || null } : {}),
    })
    .eq("id", item.id);
  fail(error, "Falha ao atualizar item");
  return list.id;
}

export type ItemEdit = {
  name: string;
  section: string | null;
  quantity: string | null;
  estimateCents: number | null;
  url: string | null;
  status: "todo" | "bought" | "gift";
  /** Only for what was bought. */
  priceCents: number | null;
  boughtBy: string | null;
  /** Who gave it, only for a gift. */
  note: string | null;
  /** The day it was bought or received. */
  on: string | null;
};

/** "Editar item" of a miscellaneous list: everything about it at once. */
export async function updateItem(ctx: Ctx, itemId: string, input: ItemEdit) {
  const { item, list } = await ownItem(ctx, itemId);
  if (list.kind !== "diverse") throw new DomainError("Só dá para editar itens de listas diversas.");
  const url = input.url ? cleanProductUrl(input.url) : null;
  if (input.url && !url) throw new DomainError("Esse link não parece válido. Ele precisa começar com https://");
  const partner = list.space === "nosso" ? ctx.household?.partner?.userId : undefined;
  if (input.boughtBy && ![ctx.userId, partner].includes(input.boughtBy)) throw new DomainError("Quem comprou não foi encontrado.");
  const got = input.status !== "todo";
  const before = item.bought_at ? instantToDate(item.bought_at) : null;
  const on = input.on ?? before ?? todayIn();
  if (got && on > todayIn()) throw new DomainError("A data não pode ser no futuro.");
  const { error } = await createAdminClient()
    .from("shopping_list_items")
    .update({
      name: input.name.trim(),
      section: input.section?.trim() || null,
      quantity: input.quantity?.trim() || null,
      estimate_cents: input.estimateCents,
      url,
      status: input.status,
      price_cents: input.status === "bought" ? input.priceCents : null,
      note: input.status === "gift" ? input.note?.trim() || null : null,
      bought_by: got ? input.boughtBy ?? item.bought_by ?? ctx.userId : null,
      bought_at: !got ? null : on === before ? item.bought_at : dateToInstant(on),
    })
    .eq("id", item.id);
  fail(error, "Falha ao salvar item");
  return list.id;
}

export async function removeItem(ctx: Ctx, itemId: string) {
  const { item, list } = await ownItem(ctx, itemId);
  const { error } = await createAdminClient().from("shopping_list_items").delete().eq("id", item.id);
  fail(error, "Falha ao remover item");
  return list.id;
}

/** "Repetir os itens de outubro": copies the items of the last finished list of the same plan/kind. */
export async function repeatLastList(ctx: Ctx, listId: string) {
  const list = await ownList(ctx, listId);
  const admin = createAdminClient();
  let query = scopeQuery(admin.from("shopping_lists").select(LIST_COLUMNS), { ...ctx, space: list.space }).eq("kind", list.kind).eq("status", "done").neq("id", list.id);
  if (list.plan_id) query = query.eq("plan_id", list.plan_id);
  const { data: previous } = await query.order("done_at", { ascending: false }).limit(1).maybeSingle();
  if (!previous) throw new DomainError("Ainda não há uma lista anterior para repetir.");
  const [{ data: items }, { data: current }] = await Promise.all([
    admin.from("shopping_list_items").select("name, quantity, section, estimate_cents, price_cents, url").eq("list_id", previous.id).in("status", ["cart", "bought"]).order("position"),
    admin.from("shopping_list_items").select("name").eq("list_id", list.id),
  ]);
  const have = new Set((current ?? []).map((i) => (i.name as string).toLowerCase()));
  const rows = (items ?? [])
    .filter((i) => !have.has((i.name as string).toLowerCase()))
    .map((i, index) => ({
      list_id: list.id,
      name: i.name,
      quantity: i.quantity,
      section: i.section,
      estimate_cents: i.price_cents ?? i.estimate_cents,
      url: i.url,
      added_by: ctx.userId,
      position: (current?.length ?? 0) + index + 1,
    }));
  if (rows.length) {
    const { error } = await admin.from("shopping_list_items").insert(rows);
    fail(error, "Falha ao repetir itens");
  }
  return rows.length;
}

/** Other open lists of the same space where left-out items can go. */
export async function otherOpenLists(ctx: Ctx, list: ShoppingList) {
  const { data } = await scopeQuery(createAdminClient().from("shopping_lists").select(LIST_COLUMNS), { ...ctx, space: list.space }).eq("status", "open").neq("id", list.id).order("created_at", { ascending: false });
  return ((data ?? []) as ShoppingList[]).filter((l) => visibleList(l, ctx));
}

/**
 * "Ligar e salvar": the debit pays for the list. Items in the cart become bought, left-out items
 * move to the list chosen for each (or are dropped), the list is done, and the debit counts for
 * the list's plan.
 */
export async function linkListDebit(ctx: Ctx, listId: string, transactionId: string, moves: Record<string, string | null>) {
  const list = await ownList(ctx, listId);
  if (list.status === "done") throw new DomainError("Essa lista já foi ligada a um débito.");
  const tx = await myDebit(ctx, transactionId);
  const admin = createAdminClient();
  const { data: items } = await admin.from("shopping_list_items").select("id, status").eq("list_id", listId);
  const left = (items ?? []).filter((i) => i.status === "todo").map((i) => i.id as string);
  const targets = new Set((await otherOpenLists(ctx, list)).map((l) => l.id));
  for (const itemId of left) {
    const to = moves[itemId];
    if (to && targets.has(to)) await admin.from("shopping_list_items").update({ list_id: to, status: "todo", bought_by: null, bought_at: null }).eq("id", itemId);
    else await admin.from("shopping_list_items").delete().eq("id", itemId);
  }
  await admin.from("shopping_list_items").update({ status: "bought" }).eq("list_id", listId).eq("status", "cart");
  const { error } = await admin
    .from("shopping_lists")
    .update({ status: "done", transaction_user_id: ctx.userId, transaction_id: tx.id, paid_cents: tx.amount_cents, done_at: new Date().toISOString() })
    .eq("id", listId);
  fail(error, "Falha ao ligar débito");
  if (list.plan_id) {
    const { data: already } = await admin.from("purchase_charges").select("id").eq("transaction_id", tx.id).maybeSingle();
    if (!already) await linkCharge(ctx, list.plan_id, tx.id, list.id);
  }
}

