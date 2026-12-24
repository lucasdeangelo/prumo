import "server-only";

// Planejamentos on WhatsApp: read them, add to the checklist, tick things off and look after the
// guests. Like the rest of the bot, reads answer at once and writes wait for "sim".
import { formatDayShort, todayIn } from "@/lib/domain/dates";
import { formatBRL } from "@/lib/domain/money";
import { byName, matchesByName, normalizeText } from "@/lib/domain/normalize";
import { countdown, dueSoon, guestCounts, isPast, itemCost, KIND_MANY, planningTotals, rangeShort, type PlanningKind } from "@/lib/domain/planning";
import type { GuestDraft, PlanFilter } from "@/lib/domain/whatsapp-intent";

import { addGuest, getPlanning, loadPlannings, saveItem, setGuestStatus, toggleItem, type PlanningFull, type PlanningGuest, type PlanningItem } from "./planning";
import { purchaseCtx } from "./purchases";

export type PlanAction =
  | { kind: "plan_items"; planningId: string; items: string[] }
  | { kind: "plan_done"; itemId: string }
  | { kind: "plan_guests"; planningId: string; guests: GuestDraft[] }
  | { kind: "guest_answer"; guestId: string; status: "yes" | "no" };

type Answer = { kind: "reply"; text: string } | { kind: "confirm"; text: string; action: PlanAction };

const ICON: Record<PlanningKind, string> = { trip: "✈️", event: "🎟️", party: "🎉" };
const ASK = "Responda ✅ *sim* para salvar ou ❌ *nao* para cancelar.";
const reply = (text: string): Answer => ({ kind: "reply", text });
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const lower = (name: string) => name.toLowerCase();

/**
 * The plannings this person sees: their own Meu ones and the couple's Nosso ones. The partner's Meu
 * plannings never come, whatever is asked.
 */
async function visiblePlannings(userId: string) {
  const mine = await purchaseCtx(userId, "meu");
  const partner = mine.household?.partner ?? null;
  const [meu, nosso] = await Promise.all([loadPlannings(mine), partner ? purchaseCtx(userId, "nosso").then(loadPlannings) : Promise.resolve([])]);
  return { ctx: mine, partner, meu, nosso, all: [...nosso, ...meu] };
}

const kindWord = (wanted: string): PlanningKind | null => {
  const word = normalizeText(wanted);
  return word.startsWith("viage") ? "trip" : word.startsWith("festa") ? "party" : word.startsWith("evento") ? "event" : null;
};

/** By name; "festa" alone is the only party there is. Open ones first, then the past ones. */
function findPlanning(plannings: PlanningFull[], wanted: string, today: string): PlanningFull | null {
  const open = plannings.filter((p) => !isPast(p, today));
  const found = byName(open, wanted) ?? byName(plannings, wanted);
  if (found) return found;
  const kind = kindWord(wanted);
  const ofKind = kind ? open.filter((p) => p.kind === kind) : [];
  return ofKind.length === 1 ? ofKind[0] : null;
}

const names = (plannings: PlanningFull[]) => plannings.slice(0, 8).map((p) => `*${p.name}*`).join(", ");
const notFound = (wanted: string, open: PlanningFull[]) =>
  `❓ Não achei um planejamento com “${wanted}”.${open.length ? `\n\nOs seus: ${names(open)}` : "\n\nCrie um em *Planos* no app."}`;

function summaryLine(p: PlanningFull, today: string): string {
  const totals = planningTotals(p.items, p.stops);
  const done = p.items.filter((i) => i.done_at).length;
  const spent = totals.committedCents > 0 ? `${totals.hasEstimates ? "≈ " : ""}${formatBRL(totals.committedCents)}${p.budget_cents ? ` de ${formatBRL(p.budget_cents)}` : ""}` : null;
  const money = spent ?? (p.budget_cents ? `orçamento ${formatBRL(p.budget_cents)}` : null);
  return [
    `${ICON[p.kind]} *${p.name}* — ${rangeShort(p.starts_on, p.ends_on)} · ${countdown(p.starts_on, p.ends_on, today)}`,
    `   ${[p.items.length ? `checklist ${done} de ${p.items.length}` : "checklist vazio", money].filter(Boolean).join(" · ")}`,
  ].join("\n");
}

function weekLines(plannings: PlanningFull[], today: string, withName: boolean): string[] {
  return plannings
    .flatMap((planning) => dueSoon(planning.items, today).map((entry) => ({ planning, ...entry })))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .slice(0, 8)
    .map(({ planning, item, payment, dueOn }) => {
      const when = dueOn < today ? `⚠️ venceu ${formatDayShort(dueOn)}` : dueOn === today ? "hoje" : formatDayShort(dueOn);
      const what = payment ? `Pagar ${payment.label} · ${item.title}: ${formatBRL(payment.amount_cents)}` : item.title;
      return `• ${when} — ${what}${withName ? ` (${planning.name})` : ""}`;
    });
}

export async function answerPlans(userId: string, filter?: PlanFilter): Promise<string> {
  const today = todayIn();
  const { partner, meu, nosso } = await visiblePlannings(userId);
  const pick = (list: PlanningFull[]) => list.filter((p) => !isPast(p, today) && (!filter || p.kind === filter));
  const ours = pick(nosso);
  const mine = pick(meu);
  if (ours.length + mine.length === 0) {
    return `🗓️ Nenhum planejamento ${filter ? `de ${lower(KIND_MANY[filter])} ` : ""}em andamento.\n\nCrie viagens, eventos e festas em *Planos* no app.`;
  }
  const week = weekLines([...ours, ...mine], today, true);
  const first = ours[0] ?? mine[0];
  return [
    `🗓️ *${filter ? KIND_MANY[filter] : "Planejamentos"}*`,
    ...(ours.length ? ["", partner ? `*Nossos (com ${partner.name}):*` : "*Nossos:*", ...ours.slice(0, 8).map((p) => summaryLine(p, today))] : []),
    ...(mine.length ? ["", partner ? "*Só seus:*" : "*Seus:*", ...mine.slice(0, 8).map((p) => summaryLine(p, today))] : []),
    ...(week.length ? ["", "*Para esta semana:*", ...week] : []),
    "",
    `Detalhes: *plano ${lower(first.name)}* · Checklist: *plano ${lower(first.name)}: item, item* · Marcar: *feito item*`,
  ].join("\n");
}

function itemLine(item: PlanningItem, today: string): string {
  const cost = itemCost(item);
  const due = item.due_on ? ` — ${item.due_on < today ? "⚠️ " : ""}até ${formatDayShort(item.due_on)}` : "";
  return `☐ ${item.title}${due}${cost.cents ? ` · ${cost.estimated ? "≈ " : ""}${formatBRL(cost.cents)}` : ""}`;
}

export async function answerPlan(userId: string, wanted: string): Promise<string> {
  const today = todayIn();
  const { partner, all } = await visiblePlannings(userId);
  const p = findPlanning(all, wanted, today);
  if (!p) return notFound(wanted, all.filter((x) => !isPast(x, today)));
  const totals = planningTotals(p.items, p.stops);
  const open = p.items.filter((i) => !i.done_at);
  const free = p.budget_cents ? p.budget_cents - totals.committedCents : null;
  const guests = guestCounts(p.guests);
  const week = weekLines([p], today, false);
  const checklist = p.items.length === 0 ? "Checklist vazio." : open.length === 0 ? `*Checklist:* tudo feito (${p.items.length}) 🎉` : `*A fazer (${open.length} de ${p.items.length}):*`;
  return [
    `${ICON[p.kind]} *${p.name}*${partner ? (p.space === "nosso" ? " (do casal)" : " (só sua)") : ""}`,
    `${p.place ? `📍 ${p.place} · ` : ""}${rangeShort(p.starts_on, p.ends_on)} · ${countdown(p.starts_on, p.ends_on, today)}`,
    "",
    `💰 Comprometido: ${totals.hasEstimates ? "≈ " : ""}${formatBRL(totals.committedCents)}${p.budget_cents ? ` de ${formatBRL(p.budget_cents)}` : ""}`,
    `✅ Pago: ${formatBRL(totals.paidCents)} · falta pagar ${formatBRL(totals.toPayCents)}`,
    ...(free !== null ? [free >= 0 ? `🟢 Livre no orçamento: ${formatBRL(free)}` : `⚠️ ${formatBRL(-free)} acima do orçamento`] : []),
    ...(week.length ? ["", "*Para esta semana:*", ...week] : []),
    "",
    checklist,
    ...open.slice(0, 15).map((i) => itemLine(i, today)),
    ...(open.length > 15 ? [`… e mais ${open.length - 15} no app`] : []),
    ...(p.guests.length ? ["", `*Convidados:* ${guests.yes} ${guests.yes === 1 ? "confirmado" : "confirmados"} de ${guests.total} · ${guests.pending} sem resposta${guests.no ? ` · ${guests.no} não ${guests.no === 1 ? "vem" : "vêm"}` : ""}`] : []),
    ...(p.stops.length ? ["", `*Roteiro:* ${many(p.stops.length, "parada", "paradas")}, ${many(p.stops.filter((s) => s.done_at).length, "feita", "feitas")}`] : []),
    "",
    `Adicionar: *plano ${lower(p.name)}: item, item* · Marcar: *feito ${lower(open[0]?.title ?? "item")}*${p.kind === "trip" ? "" : ` · Convidar: *convidar Ana, Beto 2 no plano ${lower(p.name)}*`}`,
  ].join("\n");
}

// ---------- Writes: each one is proposed first ----------

/** Open plannings to write to, by name; without a name, the only one that fits. */
async function target(userId: string, wanted: string | null, fits: (p: PlanningFull) => boolean = () => true) {
  const today = todayIn();
  const { all } = await visiblePlannings(userId);
  const open = all.filter((p) => !isPast(p, today));
  if (wanted) {
    const p = findPlanning(open, wanted, today);
    return p ? { planning: p } : { error: notFound(wanted, open) };
  }
  const candidates = open.filter(fits);
  if (candidates.length === 1) return { planning: candidates[0] };
  return { error: candidates.length ? `Em qual planejamento? ${names(candidates)}` : "🗓️ Nenhum planejamento em andamento. Crie um em *Planos* no app." };
}

export async function proposePlanItems(userId: string, wanted: string, items: string[]): Promise<Answer> {
  const found = await target(userId, wanted);
  if (!found.planning) return reply(found.error);
  return {
    kind: "confirm",
    text: [`➕ *Adicionar no checklist de ${found.planning.name}*`, "", ...items.map((i) => `☐ ${i}`), "", ASK].join("\n"),
    action: { kind: "plan_items", planningId: found.planning.id, items },
  };
}

/** Checklist items by name, in one planning or in all the open ones. */
async function findItems(userId: string, wanted: string, plan: string | null) {
  const today = todayIn();
  const { all } = await visiblePlannings(userId);
  const open = all.filter((p) => !isPast(p, today));
  const scope = plan ? [findPlanning(open, plan, today)].filter((p): p is PlanningFull => p !== null) : open;
  if (plan && scope.length === 0) return { error: notFound(plan, open) };
  const rows = scope.flatMap((planning) => planning.items.map((item) => ({ name: item.title, item, planning })));
  return { matches: matchesByName(rows, wanted) };
}

export async function proposeDone(userId: string, wanted: string, plan: string | null): Promise<Answer> {
  const found = await findItems(userId, wanted, plan);
  if (!found.matches) return reply(found.error);
  const open = found.matches.filter((m) => !m.item.done_at);
  if (open.length === 0) {
    return reply(found.matches.length ? `ℹ️ *${found.matches[0].item.title}* já está feito.` : `❓ Não achei “${wanted}” no checklist${plan ? "" : " dos planejamentos em andamento"}.`);
  }
  const exact = open.filter((m) => normalizeText(m.name) === normalizeText(wanted));
  const pick = exact.length === 1 ? exact : open;
  if (pick.length > 1) {
    return reply(["Achei mais de um:", ...pick.slice(0, 6).map((m) => `• ${m.item.title} (${m.planning.name})`), "", `Diga qual: *feito ${lower(pick[0].item.title)} no plano ${lower(pick[0].planning.name)}*`].join("\n"));
  }
  const { item, planning } = pick[0];
  const unpaid = item.payments.filter((p) => !p.paid_on).length;
  return {
    kind: "confirm",
    text: [
      "✅ *Marcar como feito*",
      "",
      `*${item.title}* — ${planning.name}`,
      ...(unpaid ? [`_${many(unpaid, "parcela continua", "parcelas continuam")} a pagar. Marque cada uma no app quando pagar._`] : []),
      "",
      ASK,
    ].join("\n"),
    action: { kind: "plan_done", itemId: item.id },
  };
}

export async function proposeGuests(userId: string, wanted: string | null, guests: GuestDraft[]): Promise<Answer> {
  // Without a name, the only party or event: trips do not have guests.
  const found = await target(userId, wanted, (p) => p.kind !== "trip");
  if (!found.planning) return reply(found.error);
  const people = guests.reduce((sum, g) => sum + g.people, 0);
  return {
    kind: "confirm",
    text: [
      `🎉 *Convidar para ${found.planning.name}*`,
      "",
      ...guests.map((g) => `• ${g.name}${g.people > 1 ? ` · ${g.people} pessoas` : ""}`),
      ...(guests.length > 1 || people > 1 ? ["", `${many(people, "pessoa", "pessoas")} no total.`] : []),
      "",
      ASK,
    ].join("\n"),
    action: { kind: "plan_guests", planningId: found.planning.id, guests },
  };
}

/** "Tia Lu confirmou": null when nobody on the lists has that name, so the message is something else. */
export async function proposeAnswer(userId: string, wanted: string, answer: "yes" | "no"): Promise<Answer | null> {
  const today = todayIn();
  const { all } = await visiblePlannings(userId);
  const rows = all.filter((p) => !isPast(p, today)).flatMap((planning) => planning.guests.map((guest) => ({ name: guest.name, guest, planning })));
  const matches = matchesByName(rows, wanted);
  if (matches.length === 0) return null;
  const exact = matches.filter((m) => normalizeText(m.name) === normalizeText(wanted));
  const pick = exact.length === 1 ? exact : matches;
  if (pick.length > 1) return reply(["Achei mais de um convidado:", ...pick.slice(0, 6).map((m) => `• ${m.guest.name} (${m.planning.name})`), "", "Diga o nome como está na lista."].join("\n"));
  const { guest, planning } = pick[0];
  const status: PlanningGuest["status"] = answer;
  if (guest.status === status) return reply(`ℹ️ ${guest.name} já estava como *${status === "yes" ? "vem" : "não vem"}* em ${planning.name}.`);
  return {
    kind: "confirm",
    text: [`${status === "yes" ? "🙌" : "🙁"} *${guest.name}${guest.people > 1 ? ` (${guest.people} pessoas)` : ""}* ${status === "yes" ? "vem" : "não vem"} para ${planning.name}`, "", ASK].join("\n"),
    action: { kind: "guest_answer", guestId: guest.id, status },
  };
}

/** Performs a confirmed proposal; every one checks again that the planning is this person's. */
export async function executePlan(userId: string, action: PlanAction): Promise<string> {
  const ctx = await purchaseCtx(userId, "meu");
  if (action.kind === "plan_items") {
    for (const title of action.items) {
      await saveItem(ctx, action.planningId, null, {
        title, category: "Outros", dueOn: null, amountCents: null, estimated: false, unitLabel: null, unitCents: null, unitCount: null,
        address: null, addressNote: null, note: null, responsibleId: null,
      });
    }
    const p = await getPlanning(ctx, action.planningId);
    const open = p.items.filter((i) => !i.done_at).length;
    return `✅ ${action.items.length === 1 ? "Item adicionado" : `${action.items.length} itens adicionados`} no checklist de *${p.name}*. Faltam ${open} de ${p.items.length}.`;
  }
  if (action.kind === "plan_done") {
    await toggleItem(ctx, action.itemId, true);
    const p = (await loadAllFor(userId)).find((x) => x.items.some((i) => i.id === action.itemId));
    if (!p) return "✅ Marcado como feito.";
    const open = p.items.filter((i) => !i.done_at).length;
    return open === 0 ? `✅ Feito! O checklist de *${p.name}* está completo 🎉` : `✅ Feito! Faltam ${open} de ${p.items.length} em *${p.name}*.`;
  }
  if (action.kind === "plan_guests") {
    for (const guest of action.guests) await addGuest(ctx, action.planningId, guest.name, guest.people);
    const p = await getPlanning(ctx, action.planningId);
    const counts = guestCounts(p.guests);
    return `✅ ${action.guests.length === 1 ? "Convidado na lista" : `${action.guests.length} convidados na lista`} de *${p.name}*. Agora são ${many(counts.total, "pessoa", "pessoas")}, ${counts.yes} ${counts.yes === 1 ? "confirmada" : "confirmadas"}.`;
  }
  await setGuestStatus(ctx, action.guestId, action.status);
  const p = (await loadAllFor(userId)).find((x) => x.guests.some((g) => g.id === action.guestId));
  if (!p) return "✅ Resposta salva.";
  const counts = guestCounts(p.guests);
  return `✅ Anotado. *${p.name}*: ${counts.yes} de ${counts.total} ${counts.total === 1 ? "pessoa confirmada" : "pessoas confirmadas"}, ${counts.pending} sem resposta.`;
}

async function loadAllFor(userId: string) {
  return (await visiblePlannings(userId)).all;
}
