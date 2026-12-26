import "server-only";

import { randomUUID } from "node:crypto";

import { addDays, daysBetween, todayIn } from "@/lib/domain/dates";
import { byTime, FILE_EXTENSION, FILE_LIMIT_BYTES, MAX_DAYS, movedPositions, savingPlan, sniffFile, splitInstalments, templateItems, type PlanningKind } from "@/lib/domain/planning";
import { cleanProductUrl, rankDebits, storeName } from "@/lib/domain/purchases";
import { fetchProductPreview } from "@/lib/integrations/product-page";
import { createAdminClient } from "@/lib/supabase/admin";

import { createGoal } from "./plans";
import { loadLists, type Ctx, type Space } from "./purchases";
import { DomainError } from "./transactions";

// Planejamentos: trips, events and parties. As in Compras, reads and writes run with the service
// role and access is checked here: every function goes through `ownPlanning`, or through a child
// row joined to its planning, so an id alone never opens someone else's planning.

export type Planning = {
  id: string;
  owner_id: string;
  household_id: string | null;
  space: Space;
  kind: PlanningKind;
  name: string;
  place: string | null;
  note: string | null;
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  budget_cents: number | null;
  goal_id: string | null;
  shopping_list_id: string | null;
  status: "active" | "done";
  created_at: string;
};
export type PlanningDay = { day: string; title: string | null; note: string | null };
export type PlanningStop = {
  id: string;
  day: string;
  at_time: string | null;
  title: string;
  category: string | null;
  duration_min: number | null;
  address: string | null;
  cost_cents: number | null;
  estimated: boolean;
  reservation: string | null;
  tip: string | null;
  note: string | null;
  done_at: string | null;
  done_by: string | null;
  position: number;
};
export type PlanningPayment = {
  id: string;
  item_id: string;
  label: string;
  amount_cents: number;
  due_on: string | null;
  paid_on: string | null;
  paid_by: string | null;
  transaction_id: string | null;
  merchant: string | null;
  account_label: string | null;
  created_at: string;
};
export type PlanningQuote = { id: string; item_id: string; supplier: string; amount_cents: number; chosen: boolean; created_at: string };
export type PlanningItem = {
  id: string;
  category: string;
  title: string;
  due_on: string | null;
  amount_cents: number | null;
  estimated: boolean;
  unit_label: string | null;
  unit_cents: number | null;
  unit_count: number | null;
  address: string | null;
  address_note: string | null;
  note: string | null;
  responsible_id: string | null;
  done_at: string | null;
  done_by: string | null;
  position: number;
  created_at: string;
  payments: PlanningPayment[];
  quotes: PlanningQuote[];
};
export type PlanningLink = { id: string; item_id: string | null; stop_id: string | null; url: string; title: string; note: string | null; created_at: string };
export type PlanningFile = { id: string; item_id: string | null; stop_id: string | null; kind: "photo" | "attachment"; name: string; mime: string; size_bytes: number; created_at: string };
export type PlanningGuest = { id: string; name: string; people: number; status: "pending" | "yes" | "no"; position: number; created_at: string };
export type PlanningFull = Planning & {
  days: PlanningDay[];
  stops: PlanningStop[];
  items: PlanningItem[];
  links: PlanningLink[];
  files: PlanningFile[];
  guests: PlanningGuest[];
};

const PLANNING = "id, owner_id, household_id, space, kind, name, place, note, starts_on, ends_on, start_time, budget_cents, goal_id, shopping_list_id, status, created_at";
const STOP = "id, day, at_time, title, category, duration_min, address, cost_cents, estimated, reservation, tip, note, done_at, done_by, position";
const PAYMENT = "id, item_id, label, amount_cents, due_on, paid_on, paid_by, transaction_id, merchant, account_label, created_at";
const ITEM = "id, category, title, due_on, amount_cents, estimated, unit_label, unit_cents, unit_count, address, address_note, note, responsible_id, done_at, done_by, position, created_at";
// One round trip: the planning with everything it holds.
const FULL = `${PLANNING}, days:planning_days(day, title, note), stops:planning_stops(${STOP}), items:planning_items(${ITEM}, payments:planning_payments(${PAYMENT}), quotes:planning_quotes(id, item_id, supplier, amount_cents, chosen, created_at)), links:planning_links(id, item_id, stop_id, url, title, note, created_at), files:planning_files(id, item_id, stop_id, kind, name, mime, size_bytes, created_at), guests:planning_guests(id, name, people, status, position, created_at)`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function inSpace(row: Pick<Planning, "owner_id" | "household_id" | "space">, ctx: Ctx): boolean {
  return row.owner_id === ctx.userId || (row.space === "nosso" && row.household_id !== null && row.household_id === ctx.household?.id);
}

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

/** Embedded rows come in no particular order. */
function sorted(row: PlanningFull): PlanningFull {
  const byCreation = (a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at);
  const byPosition = <T extends { position: number; created_at: string }>(a: T, b: T) => a.position - b.position || byCreation(a, b);
  const when = (p: PlanningPayment) => p.due_on ?? p.paid_on ?? "9999";
  row.items.sort(byPosition);
  for (const item of row.items) {
    item.payments.sort((a, b) => when(a).localeCompare(when(b)) || byCreation(a, b));
    item.quotes.sort(byCreation);
  }
  row.stops = byTime(row.stops);
  row.links.sort(byCreation);
  row.files.sort(byCreation);
  row.guests.sort(byPosition);
  return row;
}

// ---------- Reading ----------

export async function loadPlannings(ctx: Ctx): Promise<PlanningFull[]> {
  const query = createAdminClient().from("plannings").select(FULL);
  const scoped = ctx.space === "nosso" ? query.eq("space", "nosso").eq("household_id", ctx.household!.id) : query.eq("space", "meu").eq("owner_id", ctx.userId);
  const { data, error } = await scoped.order("starts_on", { ascending: false }).limit(60);
  fail(error, "Falha ao carregar planejamentos");
  return ((data ?? []) as unknown as PlanningFull[]).map(sorted).reverse();
}

async function readPlanning<T extends Planning>(ctx: Ctx, id: string, columns: string): Promise<T> {
  const { data, error } = UUID.test(id) ? await createAdminClient().from("plannings").select(columns).eq("id", id).maybeSingle() : { data: null, error: null };
  fail(error, "Falha ao carregar planejamento");
  const row = data as unknown as T | null;
  if (!row || !inSpace(row, ctx)) throw new DomainError("Planejamento não encontrado.");
  return row;
}

export async function getPlanning(ctx: Ctx, id: string): Promise<PlanningFull> {
  return sorted(await readPlanning<PlanningFull>(ctx, id, FULL));
}

const ownPlanning = (ctx: Ctx, id: string) => readPlanning<Planning>(ctx, id, PLANNING);

type ChildTable = "planning_items" | "planning_stops" | "planning_payments" | "planning_quotes" | "planning_links" | "planning_files" | "planning_guests";
type ChildRow<T> = T & { id: string; planning_id: string; planning: Planning };

/** A child row, only when this person can open its planning. */
async function ownChild<T extends object = object>(ctx: Ctx, table: ChildTable, id: string, columns = ""): Promise<ChildRow<T>> {
  const select = `id, planning_id, ${columns ? `${columns}, ` : ""}planning:plannings(${PLANNING})`;
  const { data, error } = UUID.test(id) ? await createAdminClient().from(table).select(select).eq("id", id).maybeSingle() : { data: null, error: null };
  fail(error, "Falha ao carregar");
  const row = data as unknown as ChildRow<T> | null;
  if (!row || !inSpace(row.planning, ctx)) throw new DomainError("Não encontrado. Talvez já tenha sido apagado.");
  return row;
}

/** Shopping lists that can be linked: never one kept as a surprise from the partner. */
export async function linkableLists(ctx: Ctx, space: Space) {
  if (space === "nosso" && !ctx.household?.partner) return [];
  return (await loadLists({ ...ctx, space })).filter((l) => !l.hidden_from);
}

/** The people who can be responsible for something, or have paid it. */
function people(ctx: Ctx, planning: Pick<Planning, "space">): string[] {
  const partner = planning.space === "nosso" ? ctx.household?.partner : null;
  return partner ? [ctx.userId, partner.userId] : [ctx.userId];
}

// ---------- Planning ----------

export type PlanningInput = {
  name: string;
  place: string | null;
  note: string | null;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  budgetCents: number | null;
};

function planningRow(input: PlanningInput) {
  if (input.endsOn < input.startsOn) throw new DomainError("A volta não pode ser antes da ida.");
  if (input.endsOn > addDays(input.startsOn, MAX_DAYS)) throw new DomainError(`Um planejamento pode ter até ${MAX_DAYS} dias.`);
  return { name: input.name, place: input.place, note: input.note, starts_on: input.startsOn, ends_on: input.endsOn, start_time: input.startTime, budget_cents: input.budgetCents };
}

export async function createPlanning(ctx: Ctx, input: PlanningInput & { space: Space; kind: PlanningKind; templates: string[]; withGoal: boolean }): Promise<string> {
  const shared = input.space === "nosso";
  if (shared && !ctx.household?.partner) throw new DomainError("Convide seu par para usar o espaço Nosso.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("plannings")
    .insert({ owner_id: ctx.userId, household_id: shared ? ctx.household!.id : null, space: input.space, kind: input.kind, ...planningRow(input) })
    .select("id")
    .single();
  fail(error, "Falha ao criar planejamento");
  const id = data!.id as string;
  const today = todayIn();
  const items = templateItems(input.kind, input.templates, input.startsOn, today);
  if (items.length > 0) {
    const rows = items.map((item, position) => ({ planning_id: id, category: item.category, title: item.title, due_on: item.dueOn, position, created_by: ctx.userId }));
    const { error: itemsError } = await admin.from("planning_items").insert(rows);
    fail(itemsError, "Falha ao criar checklist");
  }
  const saving = input.withGoal ? savingPlan(input.budgetCents, input.startsOn, today) : null;
  if (saving && ctx.household) {
    const goalId = await createGoal(ctx.userId, {
      name: input.name, icon: null, targetCents: input.budgetCents!, deadline: saving.deadline, method: "percent", mine: 50, theirs: 50, scope: shared ? "ours" : "mine",
    });
    const { error: goalError } = await admin.from("plannings").update({ goal_id: goalId }).eq("id", id);
    fail(goalError, "Falha ao ligar a meta");
  }
  return id;
}

export async function updatePlanning(ctx: Ctx, id: string, input: PlanningInput & { goalId: string | null; shoppingListId: string | null }) {
  const planning = await ownPlanning(ctx, id);
  if (input.goalId && input.goalId !== planning.goal_id) {
    const { data: goal } = await createAdminClient().from("goals").select("household_id, scope, created_by").eq("id", input.goalId).maybeSingle();
    const ours = goal?.scope === "ours" && goal.household_id === ctx.household?.id;
    // A personal goal never shows up in what both can see.
    const mine = planning.space === "meu" && goal?.scope === "mine" && goal.created_by === ctx.userId;
    if (!ours && !mine) throw new DomainError("Meta não encontrada.");
  }
  if (input.shoppingListId && input.shoppingListId !== planning.shopping_list_id) {
    const lists = await linkableLists(ctx, planning.space);
    if (!lists.some((l) => l.id === input.shoppingListId)) throw new DomainError("Lista não encontrada.");
  }
  const { error } = await createAdminClient().from("plannings").update({ ...planningRow(input), goal_id: input.goalId, shopping_list_id: input.shoppingListId }).eq("id", id);
  fail(error, "Falha ao salvar planejamento");
}

export async function setPlanningStatus(ctx: Ctx, id: string, status: "active" | "done") {
  await ownPlanning(ctx, id);
  const { error } = await createAdminClient().from("plannings").update({ status }).eq("id", id);
  fail(error, "Falha ao atualizar planejamento");
}

export async function deletePlanning(ctx: Ctx, id: string) {
  await ownPlanning(ctx, id);
  const paths = await storedPaths("planning_id", id);
  const { error } = await createAdminClient().from("plannings").delete().eq("id", id);
  fail(error, "Falha ao apagar planejamento");
  await dropObjects(paths);
}

// ---------- Schedule ----------

function nearPlanning(planning: Planning, day: string) {
  if (day < addDays(planning.starts_on, -30) || day > addDays(planning.ends_on, 30)) throw new DomainError("Escolha um dia perto das datas do planejamento.");
}

export async function saveDay(ctx: Ctx, planningId: string, day: string, title: string | null, note: string | null) {
  nearPlanning(await ownPlanning(ctx, planningId), day);
  const { error } = await createAdminClient().from("planning_days").upsert({ planning_id: planningId, day, title, note });
  fail(error, "Falha ao salvar o dia");
}

export type StopInput = {
  day: string;
  atTime: string | null;
  title: string;
  category: string | null;
  durationMin: number | null;
  address: string | null;
  costCents: number | null;
  estimated: boolean;
  reservation: string | null;
  tip: string | null;
  note: string | null;
};

export async function saveStop(ctx: Ctx, planningId: string, stopId: string | null, input: StopInput): Promise<string> {
  nearPlanning(await ownPlanning(ctx, planningId), input.day);
  const row = {
    day: input.day, at_time: input.atTime, title: input.title, category: input.category, duration_min: input.durationMin, address: input.address,
    cost_cents: input.costCents, estimated: input.costCents !== null && input.estimated, reservation: input.reservation, tip: input.tip, note: input.note,
  };
  const admin = createAdminClient();
  if (stopId) {
    const { data, error } = await admin.from("planning_stops").update(row).eq("id", stopId).eq("planning_id", planningId).select("id").maybeSingle();
    fail(error, "Falha ao salvar parada");
    if (!data) throw new DomainError("Parada não encontrada.");
    return stopId;
  }
  const { data, error } = await admin.from("planning_stops").insert({ ...row, planning_id: planningId, position: await nextPosition("planning_stops", planningId), created_by: ctx.userId }).select("id").single();
  fail(error, "Falha ao criar parada");
  return data!.id as string;
}

async function nextPosition(table: "planning_stops" | "planning_items" | "planning_guests", planningId: string): Promise<number> {
  const { data } = await createAdminClient().from(table).select("position").eq("planning_id", planningId).order("position", { ascending: false }).limit(1).maybeSingle();
  return data ? Number(data.position) + 1 : 0;
}

const doneFields = (ctx: Ctx, done: boolean) => ({ done_at: done ? new Date().toISOString() : null, done_by: done ? ctx.userId : null });

export async function toggleStop(ctx: Ctx, stopId: string, done: boolean) {
  await ownChild(ctx, "planning_stops", stopId);
  const { error } = await createAdminClient().from("planning_stops").update(doneFields(ctx, done)).eq("id", stopId);
  fail(error, "Falha ao atualizar parada");
}

export async function deleteStop(ctx: Ctx, stopId: string) {
  await ownChild(ctx, "planning_stops", stopId);
  const paths = await storedPaths("stop_id", stopId);
  const { error } = await createAdminClient().from("planning_stops").delete().eq("id", stopId);
  fail(error, "Falha ao apagar parada");
  await dropObjects(paths);
}

// ---------- Checklist ----------

export type ItemInput = {
  title: string;
  category: string;
  dueOn: string | null;
  amountCents: number | null;
  estimated: boolean;
  unitLabel: string | null;
  unitCents: number | null;
  unitCount: number | null;
  address: string | null;
  addressNote: string | null;
  note: string | null;
  responsibleId: string | null;
};

export async function saveItem(ctx: Ctx, planningId: string, itemId: string | null, input: ItemInput): Promise<string> {
  const planning = await ownPlanning(ctx, planningId);
  if (input.responsibleId && !people(ctx, planning).includes(input.responsibleId)) throw new DomainError("Responsável não encontrado.");
  // "Diária 560 x 6" fills the total when it was left empty.
  const amount = input.amountCents ?? (input.unitCents && input.unitCount ? input.unitCents * input.unitCount : null);
  const row = {
    title: input.title, category: input.category, due_on: input.dueOn, amount_cents: amount, estimated: amount !== null && input.estimated,
    unit_label: input.unitCents ? input.unitLabel : null, unit_cents: input.unitCents, unit_count: input.unitCents ? input.unitCount : null,
    address: input.address, address_note: input.addressNote, note: input.note, responsible_id: input.responsibleId,
  };
  const admin = createAdminClient();
  if (itemId) {
    const { data, error } = await admin.from("planning_items").update(row).eq("id", itemId).eq("planning_id", planningId).select("id").maybeSingle();
    fail(error, "Falha ao salvar item");
    if (!data) throw new DomainError("Item não encontrado.");
    return itemId;
  }
  const { data, error } = await admin.from("planning_items").insert({ ...row, planning_id: planningId, position: await nextPosition("planning_items", planningId), created_by: ctx.userId }).select("id").single();
  fail(error, "Falha ao criar item");
  return data!.id as string;
}

export async function toggleItem(ctx: Ctx, itemId: string, done: boolean) {
  await ownChild(ctx, "planning_items", itemId);
  const { error } = await createAdminClient().from("planning_items").update(doneFields(ctx, done)).eq("id", itemId);
  fail(error, "Falha ao atualizar item");
}

/** Puts these rows in this order, within the places they already hold among the others. */
async function reorder(ctx: Ctx, table: "planning_items" | "planning_guests", planningId: string, ids: string[]) {
  await ownPlanning(ctx, planningId);
  const admin = createAdminClient();
  const { data, error } = await admin.from(table).select("id, position").eq("planning_id", planningId).order("position").order("created_at");
  fail(error, "Falha ao carregar a ordem");
  const results = await Promise.all(movedPositions(data ?? [], ids).map(({ id, position }) => admin.from(table).update({ position }).eq("id", id).eq("planning_id", planningId)));
  for (const result of results) fail(result.error, "Falha ao mudar a ordem");
}

export const reorderItems = (ctx: Ctx, planningId: string, ids: string[]) => reorder(ctx, "planning_items", planningId, ids);

export async function deleteItem(ctx: Ctx, itemId: string) {
  await ownChild(ctx, "planning_items", itemId);
  const paths = await storedPaths("item_id", itemId);
  const { error } = await createAdminClient().from("planning_items").delete().eq("id", itemId);
  fail(error, "Falha ao apagar item");
  await dropObjects(paths);
}

// ---------- Instalments ----------

export async function addPayments(ctx: Ctx, itemId: string, input: { label: string | null; amountCents: number; count: number; dueOn: string | null; paid: boolean }) {
  const item = await ownChild(ctx, "planning_items", itemId);
  const paid = input.paid && input.count === 1;
  if (input.count > 1 && !input.dueOn) throw new DomainError("Informe o vencimento da 1ª parcela.");
  const parts = input.count > 1 ? splitInstalments(input.amountCents, input.count, input.dueOn!) : [{ label: input.label ?? "Pagamento", amountCents: input.amountCents, dueOn: input.dueOn }];
  const rows = parts.map((p) => ({
    planning_id: item.planning_id, item_id: itemId, label: p.label, amount_cents: p.amountCents, due_on: p.dueOn,
    paid_on: paid ? (input.dueOn && input.dueOn <= todayIn() ? input.dueOn : todayIn()) : null, paid_by: paid ? ctx.userId : null,
  }));
  const { error } = await createAdminClient().from("planning_payments").insert(rows);
  fail(error, "Falha ao salvar parcela");
}

/** Marks an instalment as paid (by whom and when), or as open again, which also drops the debit. */
export async function setPaymentPaid(ctx: Ctx, paymentId: string, input: { paidOn: string; paidBy: string } | null) {
  const payment = await ownChild(ctx, "planning_payments", paymentId);
  if (input && !people(ctx, payment.planning).includes(input.paidBy)) throw new DomainError("Quem pagou não foi encontrado.");
  if (input && input.paidOn > todayIn()) throw new DomainError("A data do pagamento não pode ser no futuro.");
  const row = input ? { paid_on: input.paidOn, paid_by: input.paidBy } : { paid_on: null, paid_by: null, transaction_user_id: null, transaction_id: null, merchant: null, account_label: null };
  const { error } = await createAdminClient().from("planning_payments").update(row).eq("id", paymentId);
  fail(error, "Falha ao atualizar parcela");
}

export async function deletePayment(ctx: Ctx, paymentId: string) {
  await ownChild(ctx, "planning_payments", paymentId);
  const { error } = await createAdminClient().from("planning_payments").delete().eq("id", paymentId);
  fail(error, "Falha ao apagar parcela");
}

// ---------- Bank debits ----------

export type PlanningDebit = { id: string; amount_cents: number; transaction_date: string; merchant: string | null };
type TxRow = { id: string; amount_cents: number; transaction_date: string; user_description: string | null; merchant: string | null; provider_description: string | null };
const TX = "id, amount_cents, transaction_date, user_description, merchant, provider_description";
const txName = (t: TxRow) => t.user_description ?? t.merchant ?? t.provider_description;

/** Own debits near the due date and amount of each open instalment, best first; one read for all of them. */
export async function debitMatches(ctx: Ctx, payments: PlanningPayment[], hint: string, limit = 1): Promise<Map<string, PlanningDebit[]>> {
  const today = todayIn();
  const open = payments.filter((p) => !p.transaction_id && (p.paid_on ?? p.due_on ?? today) <= addDays(today, 21));
  const found = new Map<string, PlanningDebit[]>();
  if (open.length === 0) return found;
  const dateOf = (p: PlanningPayment) => p.paid_on ?? p.due_on ?? today;
  const dates = open.map(dateOf).sort();
  const admin = createAdminClient();
  const [{ data, error }, { data: used }] = await Promise.all([
    admin.from("transactions").select(TX).eq("user_id", ctx.userId).eq("type", "debit").is("deleted_at", null)
      .gte("transaction_date", addDays(dates[0], -21)).lte("transaction_date", addDays(dates[dates.length - 1], 21))
      .order("transaction_date", { ascending: false }).limit(500),
    admin.from("planning_payments").select("transaction_id").eq("transaction_user_id", ctx.userId).not("transaction_id", "is", null),
  ]);
  fail(error, "Falha ao carregar débitos");
  const taken = new Set((used ?? []).map((u) => u.transaction_id as string));
  const debits = ((data ?? []) as TxRow[]).filter((t) => !taken.has(t.id)).map((t) => ({ id: t.id, amount_cents: Number(t.amount_cents), transaction_date: t.transaction_date, merchant: txName(t) }));
  for (const p of open) found.set(p.id, rankDebits(debits, { date: dateOf(p), cents: p.amount_cents, merchantHint: hint }, limit));
  return found;
}

/** Close enough to offer without being asked: within 2% of the amount and five days of the date. */
export function strongMatch(payment: PlanningPayment, debit: PlanningDebit | undefined): boolean {
  const date = payment.paid_on ?? payment.due_on;
  return Boolean(debit && date && Math.abs(debit.amount_cents - payment.amount_cents) <= payment.amount_cents * 0.02 && Math.abs(daysBetween(date, debit.transaction_date)) <= 5);
}

export async function linkPayment(ctx: Ctx, paymentId: string, transactionId: string) {
  await ownChild(ctx, "planning_payments", paymentId);
  const admin = createAdminClient();
  const { data } = await admin.from("transactions").select(`${TX}, type, account_id`).eq("id", transactionId).eq("user_id", ctx.userId).is("deleted_at", null).maybeSingle();
  if (!data || data.type !== "debit") throw new DomainError("Débito não encontrado.");
  const { data: account } = data.account_id ? await admin.from("accounts").select("name").eq("id", data.account_id).eq("user_id", ctx.userId).maybeSingle() : { data: null };
  const { error } = await admin
    .from("planning_payments")
    .update({
      transaction_user_id: ctx.userId, transaction_id: data.id, paid_on: data.transaction_date, paid_by: ctx.userId,
      merchant: txName(data as TxRow)?.slice(0, 120) ?? null, account_label: (account?.name as string | undefined)?.slice(0, 80) ?? null,
    })
    .eq("id", paymentId);
  if (error?.code === "23505") throw new DomainError("Esse débito já está ligado a outra parcela.");
  fail(error, "Falha ao ligar o débito");
}

export async function unlinkPayment(ctx: Ctx, paymentId: string) {
  await ownChild(ctx, "planning_payments", paymentId);
  const { error } = await createAdminClient().from("planning_payments").update({ transaction_user_id: null, transaction_id: null, merchant: null, account_label: null }).eq("id", paymentId);
  fail(error, "Falha ao desligar o débito");
}

// ---------- Quotes ----------

export async function addQuote(ctx: Ctx, itemId: string, supplier: string, amountCents: number) {
  const item = await ownChild(ctx, "planning_items", itemId);
  const { error } = await createAdminClient().from("planning_quotes").insert({ planning_id: item.planning_id, item_id: itemId, supplier, amount_cents: amountCents });
  fail(error, "Falha ao salvar orçamento");
}

/**
 * Choosing a quote sets the item's amount; `null` undoes the choice and keeps the amount. Said in full
 * and not toggled, so a tap sent twice ends the same.
 */
export async function chooseQuote(ctx: Ctx, itemId: string, quoteId: string | null) {
  await ownChild(ctx, "planning_items", itemId);
  const quote = quoteId ? await ownChild<{ item_id: string; amount_cents: number }>(ctx, "planning_quotes", quoteId, "item_id, amount_cents") : null;
  if (quote && quote.item_id !== itemId) throw new DomainError("Orçamento não encontrado.");
  const admin = createAdminClient();
  // Only one can be chosen, so the previous one goes first.
  const { error: clearError } = await admin.from("planning_quotes").update({ chosen: false }).eq("item_id", itemId).eq("chosen", true);
  fail(clearError, "Falha ao escolher orçamento");
  if (!quote) return;
  const { error } = await admin.from("planning_quotes").update({ chosen: true }).eq("id", quoteId!);
  fail(error, "Falha ao escolher orçamento");
  const { error: itemError } = await admin.from("planning_items").update({ amount_cents: quote.amount_cents, estimated: false, unit_label: null, unit_cents: null, unit_count: null }).eq("id", itemId);
  fail(itemError, "Falha ao atualizar o valor do item");
}

export async function deleteQuote(ctx: Ctx, quoteId: string) {
  await ownChild(ctx, "planning_quotes", quoteId);
  const { error } = await createAdminClient().from("planning_quotes").delete().eq("id", quoteId);
  fail(error, "Falha ao apagar orçamento");
}

// ---------- Links ----------

export type Parent = { itemId: string } | { stopId: string };

async function ownParent(ctx: Ctx, parent: Parent) {
  const row = "itemId" in parent ? await ownChild(ctx, "planning_items", parent.itemId) : await ownChild(ctx, "planning_stops", parent.stopId);
  return { planning_id: row.planning_id, item_id: "itemId" in parent ? parent.itemId : null, stop_id: "stopId" in parent ? parent.stopId : null };
}

export async function addLink(ctx: Ctx, parent: Parent, input: { url: string; title: string | null; note: string | null }) {
  const url = cleanProductUrl(input.url);
  if (!url) throw new DomainError("Cole um link válido, começando com https://.");
  const target = await ownParent(ctx, parent);
  let title = input.title;
  if (!title) {
    // The page's own title, when it answers; the site's name otherwise.
    const preview = await fetchProductPreview(url).catch(() => null);
    title = (preview?.ok ? preview.preview.title : null) ?? storeName(url);
  }
  const { error } = await createAdminClient().from("planning_links").insert({ ...target, url, title: title.trim().slice(0, 160), note: input.note });
  fail(error, "Falha ao salvar link");
}

export async function deleteLink(ctx: Ctx, linkId: string) {
  await ownChild(ctx, "planning_links", linkId);
  const { error } = await createAdminClient().from("planning_links").delete().eq("id", linkId);
  fail(error, "Falha ao apagar link");
}

// ---------- Photos and attachments ----------

const BUCKET = "plannings";
const MAX_FILES = 200;

async function storedPaths(column: "planning_id" | "item_id" | "stop_id", id: string): Promise<string[]> {
  const { data, error } = await createAdminClient().from("planning_files").select("storage_path").eq(column, id);
  fail(error, "Falha ao carregar arquivos");
  return (data ?? []).map((f) => f.storage_path as string);
}

/** The rows are already gone; an object left behind is unreachable, so this only gets logged. */
async function dropObjects(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await createAdminClient().storage.from(BUCKET).remove(paths);
  if (error) console.error("Falha ao remover arquivos do planejamento", error.message);
}

/** Saves a file on an item, a stop, or the planning's own album. The type comes from its bytes. */
export async function addFile(ctx: Ctx, planningId: string, parent: Parent | null, file: { name: string; bytes: Uint8Array }) {
  const target = parent ? await ownParent(ctx, parent) : { planning_id: (await ownPlanning(ctx, planningId)).id, item_id: null, stop_id: null };
  if (target.planning_id !== planningId) throw new DomainError("Planejamento não encontrado.");
  if (file.bytes.length === 0) throw new DomainError("O arquivo está vazio.");
  if (file.bytes.length > FILE_LIMIT_BYTES) throw new DomainError("O arquivo passa de 10 MB.");
  const mime = sniffFile(file.bytes);
  if (!mime) throw new DomainError("Envie uma foto (JPG, PNG ou WebP) ou um PDF.");
  if (!parent && mime === "application/pdf") throw new DomainError("Aqui entram só fotos. Anexe o PDF em um item do checklist.");
  const admin = createAdminClient();
  const { count } = await admin.from("planning_files").select("id", { count: "exact", head: true }).eq("planning_id", planningId);
  if ((count ?? 0) >= MAX_FILES) throw new DomainError(`Cada planejamento guarda até ${MAX_FILES} arquivos.`);
  const path = `${planningId}/${randomUUID()}.${FILE_EXTENSION[mime]}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, file.bytes, { contentType: mime });
  fail(error, "Falha ao guardar arquivo");
  const name = file.name.trim().slice(-120) || "Arquivo";
  const { error: rowError } = await admin.from("planning_files").insert({
    ...target, kind: mime === "application/pdf" ? "attachment" : "photo", storage_path: path, name, mime, size_bytes: file.bytes.length, uploaded_by: ctx.userId,
  });
  if (rowError) await dropObjects([path]);
  fail(rowError, "Falha ao guardar arquivo");
}

export async function deleteFile(ctx: Ctx, fileId: string) {
  const file = await ownChild<{ storage_path: string }>(ctx, "planning_files", fileId, "storage_path");
  const { error } = await createAdminClient().from("planning_files").delete().eq("id", fileId);
  fail(error, "Falha ao apagar arquivo");
  await dropObjects([file.storage_path]);
}

export async function readFile(ctx: Ctx, fileId: string): Promise<{ name: string; mime: string; body: Blob }> {
  const file = await ownChild<{ storage_path: string; name: string; mime: string }>(ctx, "planning_files", fileId, "storage_path, name, mime");
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(file.storage_path);
  fail(error, "Falha ao ler arquivo");
  return { name: file.name, mime: file.mime, body: data! };
}

// ---------- Guests ----------

export async function addGuest(ctx: Ctx, planningId: string, name: string, count: number) {
  const planning = await ownPlanning(ctx, planningId);
  const { error } = await createAdminClient().from("planning_guests").insert({ planning_id: planning.id, name, people: count, position: await nextPosition("planning_guests", planning.id) });
  fail(error, "Falha ao salvar convidado");
}

export async function setGuestStatus(ctx: Ctx, guestId: string, status: PlanningGuest["status"]) {
  await ownChild(ctx, "planning_guests", guestId);
  const { error } = await createAdminClient().from("planning_guests").update({ status }).eq("id", guestId);
  fail(error, "Falha ao atualizar convidado");
}

export const reorderGuests = (ctx: Ctx, planningId: string, ids: string[]) => reorder(ctx, "planning_guests", planningId, ids);

export async function deleteGuest(ctx: Ctx, guestId: string) {
  await ownChild(ctx, "planning_guests", guestId);
  const { error } = await createAdminClient().from("planning_guests").delete().eq("id", guestId);
  fail(error, "Falha ao apagar convidado");
}
