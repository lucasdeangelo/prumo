"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/session";
import {
  addItem,
  addLink,
  addSaving,
  chooseLink,
  createList,
  createPlan,
  linkCharge,
  linkListDebit,
  previewLink,
  purchaseCtx,
  removeItem,
  removeLink,
  repeatLastList,
  saveReserve,
  setItemStatus,
  setPlanStatus,
  unlinkCharge,
  updateItem,
  updateLink,
  updatePlan,
  type Ctx,
} from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { changed } from "@/lib/changed";
import { isIsoDate } from "@/lib/domain/dates";
import { parseBRL } from "@/lib/domain/money";
import { cleanProductUrl } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

export type FormState = { error?: string; ok?: string } | undefined;

function fields(formData: FormData) {
  return Object.fromEntries([...formData.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
}

function friendly(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  console.error("purchase action failed", error instanceof Error ? error.message : error);
  return "Algo deu errado. Tente novamente.";
}

const money = (required: boolean) =>
  z.string().optional().transform((value, ctx) => {
    if (!value?.trim()) {
      if (required) {
        ctx.addIssue({ code: "custom", message: "Informe um valor, ex.: 1.900" });
        return z.NEVER;
      }
      return null;
    }
    const cents = parseBRL(value);
    if (!cents) {
      ctx.addIssue({ code: "custom", message: "Valor inválido, ex.: 1.900 ou 45,90" });
      return z.NEVER;
    }
    return cents;
  });
const optionalInt = (min: number, max: number) => z.preprocess((v) => (v === "" || v === undefined ? null : Number(v)), z.number().int().min(min).max(max).nullable());
const space = z.preprocess((v) => (v === "nosso" ? "nosso" : "meu"), z.enum(["meu", "nosso"]));
const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

async function ctxFor(wanted?: "meu" | "nosso") {
  const { user } = await requireUser();
  return purchaseCtx(user.id, wanted ?? (await currentSpace()));
}

/** One-tap actions. A row that is already gone just disappears on the refresh. */
async function tap(formData: FormData, run: (ctx: Ctx) => Promise<unknown>) {
  const ctx = await ctxFor();
  try {
    await run(ctx);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  changed(formData);
}

// ---------- Plans ----------

const planSchema = z.object({
  space,
  kind: z.enum(["fixed", "weekly", "unforeseen", "big"]),
  name: z.string().trim().min(1, "Dê um nome ao plano").max(80),
  mode: z.preprocess((v) => (v === "type" ? "type" : "product"), z.enum(["product", "type"])),
  category: text(40),
  budget: money(false),
  monthlySaving: money(false),
  dayOfMonth: optionalInt(1, 31),
  weekday: optionalInt(0, 6),
  requirements: z.string().optional().transform((v) => (v ?? "").split(/[,\n]/).map((r) => r.trim().slice(0, 40)).filter(Boolean)),
  link: z.string().optional(),
  linkTitle: text(160),
  linkPrice: money(false),
  linkStore: text(60),
  linkImage: text(2000),
});

export async function createPlanAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = planSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = parsed.data;
  if (p.kind === "fixed" && !p.budget) return { error: "Quanto querem gastar por mês?" };
  if (p.kind === "weekly" && !p.budget) return { error: "Quanto querem gastar por semana?" };
  let id: string;
  try {
    const ctx = await ctxFor(p.space);
    const url = p.link?.trim() ? cleanProductUrl(p.link) : null;
    if (p.link?.trim() && !url) return { error: "O link precisa começar com https://" };
    const first = url
      ? p.linkTitle
        ? { url, title: p.linkTitle, priceCents: p.linkPrice, store: p.linkStore ?? "", imageUrl: p.linkImage?.startsWith("https://") ? p.linkImage : null }
        : await previewLink(url).then((preview) => ({ ...preview, url }))
      : undefined;
    id = await createPlan(
      ctx,
      {
        space: p.space,
        kind: p.kind,
        name: p.name,
        mode: p.mode,
        category: p.category,
        budgetCents: p.budget,
        monthlySavingCents: p.monthlySaving,
        dayOfMonth: p.dayOfMonth,
        weekday: p.weekday,
        requirements: p.requirements,
      },
      first ? { title: first.title, imageUrl: first.imageUrl, priceCents: first.priceCents, store: first.store, url: first.url } : undefined,
    );
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/${id}`);
}

export async function updatePlanAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = planSchema.extend({ id: z.uuid(), alertBelow: money(false) }).safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = parsed.data;
  try {
    const ctx = await ctxFor();
    await updatePlan(ctx, p.id, {
      kind: p.kind,
      name: p.name,
      mode: p.mode,
      category: p.category,
      budgetCents: p.budget,
      monthlySavingCents: p.monthlySaving,
      dayOfMonth: p.dayOfMonth,
      weekday: p.weekday,
      requirements: p.requirements,
      alertBelowCents: p.alertBelow,
    });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/${p.id}`);
}

export async function planStatusAction(formData: FormData) {
  const parsed = z.object({ id: z.uuid(), status: z.enum(["active", "bought", "archived"]) }).safeParse(fields(formData));
  if (!parsed.success) return;
  await setPlanStatus(await ctxFor(), parsed.data.id, parsed.data.status);
  changed();
  if (parsed.data.status !== "active") redirect("/purchases");
}

export async function chooseLinkAction(formData: FormData) {
  const parsed = z.object({ planId: z.uuid(), linkId: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.uuid().nullable()) }).safeParse(fields(formData));
  if (!parsed.success) return;
  await tap(formData, (ctx) => chooseLink(ctx, parsed.data.planId, parsed.data.linkId));
}

export async function addSavingAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ planId: z.uuid(), amount: money(true), direction: z.enum(["in", "out"]).default("in") }).safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  try {
    await addSaving(await ctxFor(), parsed.data.planId, parsed.data.direction === "out" ? -parsed.data.amount! : parsed.data.amount!);
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  return { ok: parsed.data.direction === "out" ? "Valor retirado." : "Guardado." };
}

// ---------- Links ----------

/** "Cole o link de um produto": goes to the screen that reads the page and asks where to save it. */
export async function pasteLinkAction(formData: FormData) {
  const url = cleanProductUrl(String(formData.get("url") ?? ""));
  const plan = z.uuid().safeParse(formData.get("plano"));
  const planQuery = plan.success ? `&plano=${plan.data}` : "";
  redirect(url ? `/purchases/link?url=${encodeURIComponent(url)}${planQuery}` : `/purchases/link?erro=1${planQuery}`);
}

const linkSchema = z.object({
  url: z.string().min(1),
  title: z.string().trim().min(1, "Dê um nome ao produto").max(160),
  price: money(false),
  priceNote: text(120),
  details: text(160),
  store: text(60),
  image: text(2000),
});

export async function saveLinkAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = linkSchema.extend({ planId: z.string() }).safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = parsed.data;
  const url = cleanProductUrl(p.url);
  if (!url) return { error: "Link inválido." };
  if (p.planId === "new") {
    const query = new URLSearchParams({ link: url, linkTitle: p.title, ...(p.price ? { linkPrice: String(p.price) } : {}), ...(p.store ? { linkStore: p.store } : {}), ...(p.image ? { linkImage: p.image } : {}) });
    redirect(`/purchases/new?${query.toString()}`);
  }
  if (!z.uuid().safeParse(p.planId).success) return { error: "Escolha onde salvar." };
  try {
    await addLink(await ctxFor(), p.planId, { url, title: p.title, priceCents: p.price, priceNote: p.priceNote, details: p.details, store: p.store ?? "", imageUrl: p.image?.startsWith("https://") ? p.image : null });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/${p.planId}`);
}

export async function updateLinkAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ id: z.uuid(), title: z.string().trim().min(1).max(160), price: money(false), priceNote: text(120), details: text(160) }).safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  let planId: string;
  try {
    planId = await updateLink(await ctxFor(), parsed.data.id, { title: parsed.data.title, priceCents: parsed.data.price, priceNote: parsed.data.priceNote, details: parsed.data.details });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/${planId}`);
}

export async function removeLinkAction(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const planId = await removeLink(await ctxFor(), id.data);
  changed();
  redirect(`/purchases/${planId}`);
}

// ---------- Charges ----------

export async function linkChargeAction(formData: FormData) {
  const parsed = z.object({ planId: z.uuid(), transactionId: z.uuid() }).safeParse(fields(formData));
  if (!parsed.success) return;
  await tap(formData, (ctx) => linkCharge(ctx, parsed.data.planId, parsed.data.transactionId));
}

export async function unlinkChargeAction(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await tap(formData, (ctx) => unlinkCharge(ctx, id.data));
}

// ---------- Reserve ----------

export async function saveReserveAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ balance: money(false), target: money(false), monthly: money(false) }).safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  try {
    await saveReserve(await ctxFor(), { balanceCents: parsed.data.balance ?? 0, targetCents: parsed.data.target, monthlyCents: parsed.data.monthly });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect("/purchases");
}

// ---------- Lists ----------

export async function createListAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      space,
      kind: z.enum(["market", "diverse"]),
      name: z.string().trim().min(1, "Dê um nome à lista").max(80),
      planId: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.uuid().nullable()),
      budget: money(false),
      note: text(120),
      surprise: z.preprocess((v) => v === "on", z.boolean()),
    })
    .safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  let id: string;
  try {
    const p = parsed.data;
    id = await createList(await ctxFor(p.space), { space: p.space, kind: p.kind, name: p.name, planId: p.planId, budgetCents: p.budget, note: p.note, surprise: p.surprise });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/lists/${id}`);
}

export async function addItemAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ listId: z.uuid(), name: z.string().trim().min(1, "Escreva o item").max(400), quantity: text(40), section: text(40), estimate: money(false) })
    .safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = parsed.data;
  try {
    const ctx = await ctxFor();
    // A pasted link becomes an item named after the product.
    const url = /^https?:\/\//i.test(p.name) ? cleanProductUrl(p.name) : null;
    if (url) {
      const preview = await previewLink(url);
      await addItem(ctx, p.listId, { name: preview.title ?? preview.store, quantity: p.quantity, section: p.section, estimateCents: p.estimate ?? preview.priceCents, url });
    } else {
      // "Arroz, feijão, café": several items at once.
      for (const name of p.name.split(/[,;\n]/).map((n) => n.trim()).filter(Boolean).slice(0, 30)) {
        await addItem(ctx, p.listId, { name: name.slice(0, 120), quantity: p.quantity, section: p.section, estimateCents: p.estimate, url: null });
      }
    }
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  return { ok: "Adicionado." };
}

export async function itemStatusAction(formData: FormData) {
  const parsed = z.object({ id: z.uuid(), status: z.enum(["todo", "cart", "bought", "gift"]), price: money(false), note: text(80) }).safeParse(fields(formData));
  if (!parsed.success) return;
  const { id, status, price, note } = parsed.data;
  await tap(formData, (ctx) => setItemStatus(ctx, id, status, { ...(price !== null ? { priceCents: price } : {}), ...(note !== null ? { note } : {}) }));
}

const optionalDate = z.string().optional().transform((v) => v || null).refine((v) => v === null || isIsoDate(v), "Data inválida");

export async function updateItemAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(1, "Dê um nome ao item").max(120, "Use até 120 caracteres no nome"),
      section: text(40),
      quantity: text(40),
      estimate: money(false),
      url: text(2000),
      status: z.enum(["todo", "bought", "gift"]),
      price: money(false),
      boughtBy: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.uuid("Quem comprou?").nullable()),
      note: text(80),
      on: optionalDate,
    })
    .safeParse(fields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { id, estimate, price, ...rest } = parsed.data;
  let listId: string;
  try {
    listId = await updateItem(await ctxFor(), id, { ...rest, estimateCents: estimate, priceCents: price });
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/lists/${listId}`);
}

export async function removeItemAction(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await tap(formData, (ctx) => removeItem(ctx, id.data));
}

export async function repeatListAction(_: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(formData.get("listId"));
  if (!id.success) return { error: "Lista inválida." };
  try {
    const added = await repeatLastList(await ctxFor(), id.data);
    changed();
    return { ok: added ? `${added} ${added === 1 ? "item voltou" : "itens voltaram"} para a lista.` : "Os itens da lista anterior já estão aqui." };
  } catch (error) {
    return { error: friendly(error) };
  }
}

export async function linkListDebitAction(_: FormState, formData: FormData): Promise<FormState> {
  const raw = fields(formData);
  const parsed = z.object({ listId: z.uuid(), transactionId: z.uuid({ message: "Escolha o débito da compra." }) }).safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const moves: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key.startsWith("move:") && z.uuid().safeParse(key.slice(5)).success) moves[key.slice(5)] = z.uuid().safeParse(value).success ? value : null;
  }
  try {
    await linkListDebit(await ctxFor(), parsed.data.listId, parsed.data.transactionId, moves);
  } catch (error) {
    return { error: friendly(error) };
  }
  changed();
  redirect(`/purchases/lists/${parsed.data.listId}`);
}
