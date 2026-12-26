"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  addFile,
  addGuest,
  addLink,
  addPayments,
  addQuote,
  chooseQuote,
  createPlanning,
  deleteFile,
  deleteGuest,
  deleteItem,
  deleteLink,
  deletePayment,
  deletePlanning,
  deleteQuote,
  deleteStop,
  linkPayment,
  reorderGuests,
  reorderItems,
  saveDay,
  saveItem,
  saveStop,
  setGuestStatus,
  setPaymentPaid,
  setPlanningStatus,
  toggleItem,
  toggleStop,
  unlinkPayment,
  updatePlanning,
  type Parent,
} from "@/lib/application/planning";
import { purchaseCtx, type Ctx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { requireUser } from "@/lib/auth/session";
import { changed, changedTo } from "@/lib/changed";
import { isIsoDate } from "@/lib/domain/dates";
import { parseBRL } from "@/lib/domain/money";
import { PLANNING_KINDS, TEMPLATES } from "@/lib/domain/planning";
import { currentSpace, SPACE_COOKIE, SPACE_COOKIE_OPTIONS } from "@/lib/space";

export type FormState = { error?: string; ok?: string } | undefined;

function fields(formData: FormData) {
  return Object.fromEntries([...formData.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
}

function friendly(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  console.error("planning action failed", error instanceof Error ? error.message : error);
  return "Algo deu errado. Tente novamente.";
}

const issue = (error: z.ZodError) => ({ error: error.issues[0]?.message ?? "Dados inválidos" });

const money = z.string().optional().transform((value, ctx) => {
  if (!value?.trim()) return null;
  const cents = parseBRL(value);
  if (!cents || cents < 0) {
    ctx.addIssue({ code: "custom", message: "Valor inválido, ex.: 1.900 ou 45,90" });
    return z.NEVER;
  }
  return cents;
});
const text = (max: number) => z.string().trim().max(max, `Use até ${max} caracteres`).optional().transform((v) => v || null);
const required = (message: string, max: number) => z.string({ error: message }).trim().min(1, message).max(max, `Use até ${max} caracteres`);
const date = (message: string) => z.string({ error: message }).refine(isIsoDate, message);
const optionalDate = z.string().optional().transform((v) => v || null).refine((v) => v === null || isIsoDate(v), "Data inválida");
const time = z.string().optional().transform((v) => v || null).refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/.test(v), "Horário inválido");
const flag = z.preprocess((v) => v === "on" || v === "1", z.boolean());
const optionalInt = (min: number, max: number, message: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : Number(v)), z.number({ error: message }).int(message).min(min, message).max(max, message).nullable());
const optionalId = z.preprocess((v) => (v === "" || v === undefined ? null : v), z.uuid("Opção inválida").nullable());
const space = z.preprocess((v) => (v === "nosso" ? "nosso" : "meu"), z.enum(["meu", "nosso"]));

async function context(wanted?: "meu" | "nosso"): Promise<Ctx> {
  const { user } = await requireUser();
  return purchaseCtx(user.id, wanted ?? (await currentSpace()));
}

/** One-tap actions (check, delete, choose). A row that is already gone just disappears on refresh. */
async function tap(formData: FormData, run: (ctx: Ctx) => Promise<void>) {
  const ctx = await context();
  try {
    await run(ctx);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  changed(formData);
}

const idOf = (formData: FormData, name = "id") => String(formData.get(name) ?? "");

/** Forms that stay on the page: the message comes back under the fields. */
async function submit(run: (ctx: Ctx) => Promise<void>, ok: string): Promise<FormState> {
  try {
    await run(await context());
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  return { ok };
}

// ---------- Planning ----------

const planningFields = {
  name: required("Dê um nome ao planejamento", 80),
  place: text(160),
  note: text(80),
  startsOn: date("Informe a data"),
  endsOn: optionalDate,
  startTime: time,
  budget: money,
};
const createSchema = z.object({ ...planningFields, space, kind: z.enum(PLANNING_KINDS), withGoal: flag });

export async function createPlanningAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = createSchema.safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  const known = TEMPLATES[p.kind].map((t) => t.id);
  const templates = formData.getAll("template").map(String).filter((t) => known.includes(t));
  let id: string;
  try {
    id = await createPlanning(await context(p.space), { ...p, endsOn: p.endsOn ?? p.startsOn, budgetCents: p.budget, templates });
  } catch (error) {
    return { error: friendly(error) };
  }
  // Going back to the list has to show the planning just created.
  (await cookies()).set(SPACE_COOKIE, p.space, SPACE_COOKIE_OPTIONS);
  changed();
  redirect(`/plans/${id}`);
}

const updateSchema = z.object({ ...planningFields, id: z.uuid(), goalId: optionalId, shoppingListId: optionalId });

export async function updatePlanningAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = updateSchema.safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  try {
    await updatePlanning(await context(), p.id, { ...p, endsOn: p.endsOn ?? p.startsOn, budgetCents: p.budget });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/plans/${p.id}`);
}

export async function planningStatusAction(formData: FormData) {
  await tap(formData, (ctx) => setPlanningStatus(ctx, idOf(formData), formData.get("status") === "done" ? "done" : "active"));
}

export async function deletePlanningAction(formData: FormData) {
  await tap(formData, (ctx) => deletePlanning(ctx, idOf(formData)));
  redirect("/plans");
}

// ---------- Schedule ----------

export async function saveDayAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ planning: z.uuid(), day: date("Data inválida"), title: text(80), note: text(80) }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  return submit((ctx) => saveDay(ctx, p.planning, p.day, p.title, p.note), "Dia salvo.");
}

/** "Novo dia" on the plan: any date, including one outside the trip. */
export async function openDayAction(formData: FormData) {
  const day = String(formData.get("day") ?? "");
  const planning = z.uuid().safeParse(formData.get("planning"));
  if (!planning.success) redirect("/plans");
  redirect(isIsoDate(day) ? `/plans/${planning.data}/day/${day}` : `/plans/${planning.data}`);
}

const stopSchema = z.object({
  planning: z.uuid(),
  id: optionalId,
  day: date("Escolha o dia"),
  atTime: time,
  title: required("Dê um nome à parada", 100),
  category: text(40),
  durationMin: optionalInt(1, 1440, "Duração em minutos, até 1440"),
  address: text(200),
  cost: money,
  estimated: flag,
  reservation: text(80),
  tip: text(160),
  note: text(500),
});

export async function saveStopAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = stopSchema.safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  try {
    await saveStop(await context(), p.planning, p.id, { ...p, costCents: p.cost });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/plans/${p.planning}/day/${p.day}`);
}

export async function toggleStopAction(formData: FormData) {
  await tap(formData, (ctx) => toggleStop(ctx, idOf(formData), formData.get("done") === "1"));
}

export async function deleteStopAction(formData: FormData) {
  const day = String(formData.get("day") ?? "");
  await tap(formData, (ctx) => deleteStop(ctx, idOf(formData)));
  redirect(`/plans/${idOf(formData, "planning")}${isIsoDate(day) ? `/day/${day}` : ""}`);
}

// ---------- Checklist ----------

const itemSchema = z.object({
  planning: z.uuid(),
  id: optionalId,
  title: required("Dê um nome ao item", 100),
  category: text(40),
  dueOn: optionalDate,
  amount: money,
  estimated: flag,
  unitLabel: text(40),
  unit: money,
  unitCount: optionalInt(1, 9999, "Quantidade inválida"),
  address: text(200),
  addressNote: text(160),
  note: text(1000),
  responsibleId: optionalId,
});

export async function saveItemAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = itemSchema.safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  let id: string;
  try {
    id = await saveItem(await context(), p.planning, p.id, { ...p, category: p.category ?? "Outros", amountCents: p.amount, unitCents: p.unit });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/plans/${p.planning}/items/${id}`);
}

export async function toggleItemAction(formData: FormData) {
  await tap(formData, (ctx) => toggleItem(ctx, idOf(formData), formData.get("done") === "1"));
}

export async function deleteItemAction(formData: FormData) {
  await tap(formData, (ctx) => deleteItem(ctx, idOf(formData)));
  changedTo(formData, `/plans/${idOf(formData, "planning")}/checklist`);
}

/** `id`, repeated: the rows in their new order. */
const orderOf = (formData: FormData) => formData.getAll("id").map(String).slice(0, 500);

export async function reorderItemsAction(formData: FormData) {
  await tap(formData, (ctx) => reorderItems(ctx, idOf(formData, "planning"), orderOf(formData)));
}

// ---------- Instalments and debits ----------

export async function addPaymentAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ item: z.uuid(), label: text(60), amount: money, count: optionalInt(1, 48, "De 1 a 48 parcelas"), dueOn: optionalDate, paid: flag })
    .safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const { item, amount, count, ...rest } = parsed.data;
  if (!amount) return { error: "Informe o valor." };
  return submit((ctx) => addPayments(ctx, item, { ...rest, label: rest.label ?? "Pagamento", amountCents: amount, count: count ?? 1 }), "Pagamento salvo.");
}

export async function payPaymentAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ id: z.uuid(), paidOn: date("Informe a data"), paidBy: z.uuid("Quem pagou?") }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const { id, ...paid } = parsed.data;
  return submit((ctx) => setPaymentPaid(ctx, id, paid), "Parcela marcada como paga.");
}

export async function unpayPaymentAction(formData: FormData) {
  await tap(formData, (ctx) => setPaymentPaid(ctx, idOf(formData), null));
}

export async function deletePaymentAction(formData: FormData) {
  await tap(formData, (ctx) => deletePayment(ctx, idOf(formData)));
  // Its own screen is gone with it.
  redirect(`/plans/${idOf(formData, "planning")}/items/${idOf(formData, "item")}`);
}

export async function linkPaymentAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ planning: z.uuid(), item: z.uuid(), payment: z.uuid(), transaction: z.uuid("Escolha um débito") }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  try {
    await linkPayment(await context(), p.payment, p.transaction);
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/plans/${p.planning}/items/${p.item}`);
}

export async function unlinkPaymentAction(formData: FormData) {
  await tap(formData, (ctx) => unlinkPayment(ctx, idOf(formData)));
}

// ---------- Quotes, links, files and guests ----------

export async function addQuoteAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ item: z.uuid(), supplier: required("De quem é o orçamento?", 60), amount: money }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const { item, supplier, amount } = parsed.data;
  if (!amount) return { error: "Informe o valor." };
  return submit((ctx) => addQuote(ctx, item, supplier, amount), "Orçamento salvo.");
}

export async function chooseQuoteAction(formData: FormData) {
  await tap(formData, (ctx) => chooseQuote(ctx, idOf(formData, "item"), idOf(formData, "quote") || null));
}

export async function deleteQuoteAction(formData: FormData) {
  await tap(formData, (ctx) => deleteQuote(ctx, idOf(formData)));
}

function parentOf(formData: FormData): Parent | null {
  const item = idOf(formData, "item");
  const stop = idOf(formData, "stop");
  return item ? { itemId: item } : stop ? { stopId: stop } : null;
}

export async function addLinkAction(_: FormState, formData: FormData): Promise<FormState> {
  const parent = parentOf(formData);
  const parsed = z.object({ url: required("Cole o link", 2000), title: text(160), note: text(120) }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  if (!parent) return { error: "Dados inválidos" };
  return submit((ctx) => addLink(ctx, parent, parsed.data), "Link salvo.");
}

export async function deleteLinkAction(formData: FormData) {
  await tap(formData, (ctx) => deleteLink(ctx, idOf(formData)));
}

export async function addFileAction(_: FormState, formData: FormData): Promise<FormState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha um arquivo." };
  return submit(
    async (ctx) => { await addFile(ctx, idOf(formData, "planning"), parentOf(formData), { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }); },
    "Arquivo salvo.",
  );
}

export async function deleteFileAction(formData: FormData) {
  await tap(formData, (ctx) => deleteFile(ctx, idOf(formData)));
}

export async function addGuestAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ planning: z.uuid(), name: required("Nome do convidado", 80), people: optionalInt(1, 50, "De 1 a 50 pessoas") }).safeParse(fields(formData));
  if (!parsed.success) return issue(parsed.error);
  const p = parsed.data;
  return submit((ctx) => addGuest(ctx, p.planning, p.name, p.people ?? 1), "Convidado salvo.");
}

export async function guestStatusAction(formData: FormData) {
  const status = z.enum(["pending", "yes", "no"]).safeParse(formData.get("status"));
  if (!status.success) return;
  await tap(formData, (ctx) => setGuestStatus(ctx, idOf(formData), status.data));
}

export async function reorderGuestsAction(formData: FormData) {
  await tap(formData, (ctx) => reorderGuests(ctx, idOf(formData, "planning"), orderOf(formData)));
}

export async function deleteGuestAction(formData: FormData) {
  await tap(formData, (ctx) => deleteGuest(ctx, idOf(formData)));
}
