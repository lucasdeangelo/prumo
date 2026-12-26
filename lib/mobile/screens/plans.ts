import "server-only";

import { notFound } from "next/navigation";

import { openPlanning } from "@/app/(app)/plans/load";
import { goalsOverview } from "@/lib/application/couple-data";
import { debitMatches, linkableLists, loadPlannings, strongMatch, type PlanningDebit, type PlanningFull } from "@/lib/application/planning";
import { purchaseCtx } from "@/lib/application/purchases";
import { requireUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

import { person } from "./shared";

// Planejamentos for the app. A planning goes whole: its checklist, days, guests and photos are drawn on
// the phone from the same data (lib/domain/planning.ts), so those screens open without asking again.

type Params = Record<string, string>;
type Opened = Awaited<ReturnType<typeof openPlanning>>;

function planningView(p: PlanningFull) {
  const { id, space, kind, name, place, note, starts_on, ends_on, start_time, budget_cents, goal_id, shopping_list_id, status, days, stops, items, links, files, guests } = p;
  return { id, space, kind, name, place, note, starts_on, ends_on, start_time, budget_cents, goal_id, shopping_list_id, status, days, stops, items, links, files, guests };
}

const base = ({ user, planning, crew, today }: Opened) => ({
  planning: planningView(planning),
  crew: crew.map((c) => ({ userId: c.userId, person: { name: c.person.name, initial: c.person.initial, color: c.person.color } })),
  me: user.id,
  today,
});

const debitView = (d: PlanningDebit) => ({ id: d.id, merchant: d.merchant ?? "Sem descrição", date: d.transaction_date, cents: d.amount_cents });

const goalsOf = async ({ ctx, planning, today, user }: Opened) =>
  ctx.household ? goalsOverview(ctx.household.id, today, planning.space === "nosso" ? {} : { ownerId: user.id }) : [];

export async function plans() {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const today = todayIn();
  const house = ctx.household;
  const plannings = await loadPlannings(ctx);
  const goals = house && plannings.some((p) => p.goal_id) ? await goalsOverview(house.id, today, ctx.space === "nosso" ? {} : { ownerId: user.id }) : [];
  return {
    space: ctx.space,
    me: house ? person(house.me) : null,
    partner: house?.partner ? person(house.partner) : null,
    today,
    plannings: plannings.map(planningView),
    goals: goals.map((g) => ({ id: g.id, name: g.name })),
  };
}

export async function newPlanning() {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  return { today: todayIn(), partnerName: ctx.household?.partner?.name ?? null, space: ctx.space, canSave: Boolean(ctx.household) };
}

export async function planning({ id }: Params) {
  const opened = await openPlanning(id);
  const p = opened.planning;
  const [goals, lists] = await Promise.all([p.goal_id ? goalsOf(opened) : [], p.shopping_list_id ? linkableLists(opened.ctx, p.space) : []]);
  const goal = goals.find((g) => g.id === p.goal_id);
  const list = lists.find((l) => l.id === p.shopping_list_id);
  return {
    ...base(opened),
    goal: goal ? { id: goal.id, name: goal.name, savedCents: goal.savedCents } : null,
    list: list ? { id: list.id, name: list.name, toBuy: list.items.filter((i) => i.status === "todo").length } : null,
  };
}

export async function editPlanning({ id }: Params) {
  const opened = await openPlanning(id);
  const [goals, lists] = await Promise.all([goalsOf(opened), linkableLists(opened.ctx, opened.planning.space)]);
  return { ...base(opened), goals: goals.map((g) => ({ id: g.id, name: g.name })), lists: lists.map((l) => ({ id: l.id, name: l.name })) };
}

export async function planningItem({ id, itemId }: Params) {
  const opened = await openPlanning(id);
  const item = opened.planning.items.find((i) => i.id === itemId);
  if (!item) notFound();
  const matches = await debitMatches(opened.ctx, item.payments, item.title);
  const suggestions = item.payments.flatMap((payment) => {
    const debit = matches.get(payment.id)?.[0];
    return debit && strongMatch(payment, debit) ? [{ paymentId: payment.id, label: payment.label, debit: debitView(debit) }] : [];
  });
  return { ...base(opened), suggestions };
}

export async function planningPayment({ id, itemId, paymentId }: Params) {
  const opened = await openPlanning(id);
  const item = opened.planning.items.find((i) => i.id === itemId);
  const payment = item?.payments.find((p) => p.id === paymentId);
  if (!item || !payment) notFound();
  const debits = (await debitMatches(opened.ctx, [payment], item.title, 6)).get(payment.id) ?? [];
  return { ...base(opened), debits: debits.map(debitView) };
}
