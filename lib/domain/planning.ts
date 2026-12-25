// Planejamentos: trips, events and parties. Pure functions only.
import { addDays, addMonths, daysBetween, formatDayShort, monthOf } from "./dates";

export type PlanningKind = "trip" | "event" | "party";
export const PLANNING_KINDS: PlanningKind[] = ["trip", "event", "party"];
export const KIND_ONE: Record<PlanningKind, string> = { trip: "Viagem", event: "Evento", party: "Festa" };
export const KIND_MANY: Record<PlanningKind, string> = { trip: "Viagens", event: "Eventos", party: "Festas" };
export const KIND_HINT: Record<PlanningKind, string> = {
  trip: "Roteiro por dia, reservas, documentos e mala",
  event: "Casamento, formatura, show · roupa, presente, transporte",
  party: "Convidados, fornecedores e roteiro do dia",
};

/** Longest planning, as in the database. */
export const MAX_DAYS = 120;

// ---------- Ready-made checklists ----------

/** `before`: days before the start when it should be done. */
type TemplateItem = { title: string; before?: number };
export type ChecklistTemplate = { id: string; label: string; category: string; on: boolean; items: TemplateItem[] };

const BEACH_BAG = ["Protetor solar", "Roupa de banho", "Canga ou toalha de praia", "Chinelo", "Boné e óculos de sol", "Repelente", "Remédios de uso diário", "Carregadores", "Nécessaire", "Saída de praia", "Garrafa de água"];

export const TEMPLATES: Record<PlanningKind, ChecklistTemplate[]> = {
  trip: [
    {
      id: "reservas",
      label: "Reservas",
      category: "Reservas",
      on: true,
      items: [
        { title: "Passagens de ida e volta", before: 90 },
        { title: "Hospedagem", before: 75 },
        { title: "Passeios com hora marcada", before: 30 },
        { title: "Seguro viagem", before: 15 },
      ],
    },
    {
      id: "documentos",
      label: "Documentos",
      category: "Documentos",
      on: true,
      items: [
        { title: "Conferir validade do RG ou passaporte", before: 60 },
        { title: "Salvar as reservas no celular", before: 3 },
        { title: "Fazer o check-in do voo", before: 2 },
      ],
    },
    { id: "praia", label: "Mala de praia", category: "Mala", on: true, items: BEACH_BAG.map((title) => ({ title, before: 1 })) },
    {
      id: "carro",
      label: "Carro e pedágio",
      category: "Carro",
      on: false,
      items: [
        { title: "Revisão do carro", before: 14 },
        { title: "Documento do carro em dia", before: 14 },
        { title: "Calibrar pneus e estepe", before: 1 },
        { title: "Tag ou dinheiro do pedágio", before: 1 },
      ],
    },
    { id: "pet", label: "Pet sitter", category: "Antes de ir", on: true, items: [{ title: "Combinar quem cuida do pet", before: 21 }] },
  ],
  event: [
    {
      id: "roupa",
      label: "Roupa e cabelo",
      category: "Roupa e cabelo",
      on: true,
      items: [
        { title: "Escolher as roupas", before: 45 },
        { title: "Ajustes na costureira", before: 21 },
        { title: "Marcar cabelo e barba", before: 14 },
      ],
    },
    {
      id: "presente",
      label: "Presente",
      category: "Presente",
      on: true,
      items: [
        { title: "Escolher o presente", before: 21 },
        { title: "Cartão ou mensagem", before: 3 },
      ],
    },
    {
      id: "transporte",
      label: "Transporte",
      category: "Transporte",
      on: true,
      items: [
        { title: "Decidir como ir e voltar", before: 14 },
        { title: "Ver estacionamento no local", before: 3 },
      ],
    },
    {
      id: "hospedagem",
      label: "Hospedagem",
      category: "Hospedagem",
      on: false,
      items: [
        { title: "Reservar onde dormir", before: 45 },
        { title: "Confirmar o horário do check-in", before: 3 },
      ],
    },
  ],
  party: [
    {
      id: "comida",
      label: "Comida e bebida",
      category: "Comida e bebida",
      on: true,
      items: [
        { title: "Salgados", before: 21 },
        { title: "Bolo e doces", before: 21 },
        { title: "Bebidas", before: 7 },
        { title: "Copos, pratos e guardanapos", before: 7 },
        { title: "Gelo", before: 1 },
      ],
    },
    {
      id: "estrutura",
      label: "Estrutura",
      category: "Estrutura",
      on: true,
      items: [
        { title: "Mesas e cadeiras", before: 21 },
        { title: "Caixa de som", before: 7 },
        { title: "Avisar os vizinhos", before: 7 },
        { title: "Limpeza antes e depois", before: 3 },
      ],
    },
    {
      id: "convites",
      label: "Convites",
      category: "Convites",
      on: true,
      items: [
        { title: "Fazer a lista de convidados", before: 45 },
        { title: "Enviar os convites", before: 30 },
      ],
    },
    {
      id: "decoracao",
      label: "Decoração",
      category: "Decoração",
      on: false,
      items: [
        { title: "Escolher as referências", before: 30 },
        { title: "Balões e flores", before: 7 },
        { title: "Playlist", before: 3 },
      ],
    },
  ],
};

export type NewItem = { category: string; title: string; dueOn: string | null };

/** Items of the chosen templates. A date that has already passed is left empty. */
export function templateItems(kind: PlanningKind, ids: string[], startsOn: string, today: string): NewItem[] {
  return TEMPLATES[kind]
    .filter((t) => ids.includes(t.id))
    .flatMap((t) =>
      t.items.map((item) => {
        const due = item.before === undefined ? null : addDays(startsOn, -item.before);
        return { category: t.category, title: item.title, dueOn: due && due >= today ? due : null };
      }),
    );
}

// ---------- Money ----------

export type PaymentLite = { amount_cents: number; paid_on: string | null; paid_by: string | null; due_on: string | null };
export type QuoteLite = { amount_cents: number; chosen: boolean };
export type ItemLite = { amount_cents: number | null; estimated: boolean; done_at: string | null; done_by: string | null; payments: PaymentLite[]; quotes: QuoteLite[] };
export type StopLite = { cost_cents: number | null; estimated: boolean; done_at: string | null; done_by: string | null };

/**
 * What an item costs: its amount, or the sum of its instalments when they go above it. Without
 * either, the cheapest quote stands in as an estimate.
 */
export function itemCost(item: Pick<ItemLite, "amount_cents" | "estimated" | "payments" | "quotes">): { cents: number | null; estimated: boolean } {
  const instalments = item.payments.reduce((s, p) => s + p.amount_cents, 0);
  if (item.amount_cents !== null) return instalments > item.amount_cents ? { cents: instalments, estimated: false } : { cents: item.amount_cents, estimated: item.estimated };
  if (instalments > 0) return { cents: instalments, estimated: false };
  if (item.quotes.length > 0) return { cents: Math.min(...item.quotes.map((q) => q.amount_cents)), estimated: true };
  return { cents: null, estimated: false };
}

export type PaidPart = { userId: string | null; cents: number };

/** Who already paid what of an item. Without instalments, a done item counts as paid by whoever did it. */
export function itemPaid(item: ItemLite): PaidPart[] {
  if (item.payments.length > 0) return item.payments.filter((p) => p.paid_on).map((p) => ({ userId: p.paid_by, cents: p.amount_cents }));
  const { cents } = itemCost(item);
  return item.done_at && cents ? [{ userId: item.done_by, cents }] : [];
}

export type PlanningTotals = {
  /** Everything with a price: paid, still to pay, and estimates. */
  committedCents: number;
  paidCents: number;
  toPayCents: number;
  hasEstimates: boolean;
  paidBy: Map<string, number>;
};

export function planningTotals(items: ItemLite[], stops: StopLite[]): PlanningTotals {
  let committed = 0;
  let paid = 0;
  let hasEstimates = false;
  const paidBy = new Map<string, number>();
  const add = (part: PaidPart) => {
    paid += part.cents;
    if (part.userId) paidBy.set(part.userId, (paidBy.get(part.userId) ?? 0) + part.cents);
  };
  for (const item of items) {
    const cost = itemCost(item);
    committed += cost.cents ?? 0;
    if (cost.cents && cost.estimated && !item.done_at) hasEstimates = true;
    itemPaid(item).forEach(add);
  }
  for (const stop of stops) {
    if (!stop.cost_cents) continue;
    committed += stop.cost_cents;
    if (stop.done_at) add({ userId: stop.done_by, cents: stop.cost_cents });
    else if (stop.estimated) hasEstimates = true;
  }
  return { committedCents: committed, paidCents: paid, toPayCents: Math.max(0, committed - paid), hasEstimates, paidBy };
}

/** "Para ficar 50/50": who sends how much to whom, or null when it is already even. */
export function evenOut(paidBy: Map<string, number>, a: string, b: string): { from: string; to: string; cents: number } | null {
  const diff = (paidBy.get(a) ?? 0) - (paidBy.get(b) ?? 0);
  const cents = Math.floor(Math.abs(diff) / 2);
  if (cents === 0) return null;
  return diff > 0 ? { from: b, to: a, cents } : { from: a, to: b, cents };
}

/** Splits a total in equal instalments a month apart; the cents left over go to the first. */
export function splitInstalments(totalCents: number, count: number, firstDue: string): Array<{ label: string; amountCents: number; dueOn: string }> {
  const base = Math.floor(totalCents / count);
  return Array.from({ length: count }, (_, i) => ({
    label: count === 1 ? "Pagamento" : `${i + 1}ª parcela`,
    amountCents: i === 0 ? totalCents - base * (count - 1) : base,
    dueOn: addMonths(firstDue, i),
  }));
}

/** The goal the form offers: how much a month until the month before the trip. */
export function savingPlan(budgetCents: number | null, startsOn: string | null, today: string): { monthlyCents: number; deadline: string } | null {
  if (!budgetCents || !startsOn) return null;
  const thisMonth = `${monthOf(today)}-01`;
  const startMonth = `${monthOf(startsOn)}-01`;
  const before = addMonths(startMonth, -1);
  const deadline = before > thisMonth ? before : startMonth;
  if (deadline <= thisMonth) return null;
  const index = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return { monthlyCents: Math.ceil(budgetCents / (index(deadline) - index(thisMonth))), deadline };
}

// ---------- Progress ----------

/** "Em andamento · 1 de 3 parcelas", "Pago · 3 parcelas"; null for an item without instalments. */
export function instalmentStatus(payments: PaymentLite[]): { paid: number; total: number; label: string } | null {
  if (payments.length === 0) return null;
  const paid = payments.filter((p) => p.paid_on).length;
  const total = payments.length;
  const word = total === 1 ? "parcela" : "parcelas";
  if (paid === total) return { paid, total, label: `Pago · ${total} ${word}` };
  return { paid, total, label: paid === 0 ? `A pagar · ${total} ${word}` : `Em andamento · ${paid} de ${total} ${word}` };
}

export function isPast(planning: { status: "active" | "done"; ends_on: string }, today: string): boolean {
  return planning.status === "done" || planning.ends_on < today;
}

export type DuePayment = PaymentLite & { id: string; label: string };
export type DueItem = { id: string; due_on: string | null; done_at: string | null; payments: DuePayment[] };
export type DueEntry<T extends DueItem> = { item: T; payment: T["payments"][number] | null; dueOn: string };

/**
 * What asks for attention this week: instalments and open items due up to seven days from now,
 * overdue ones included, by date. An item with an instalment in the list does not show twice.
 */
export function dueSoon<T extends DueItem>(items: T[], today: string): Array<DueEntry<T>> {
  const limit = addDays(today, 7);
  const entries: Array<DueEntry<T>> = [];
  for (const item of items) {
    const payments = item.payments.filter((p) => !p.paid_on && p.due_on && p.due_on <= limit);
    for (const payment of payments) entries.push({ item, payment, dueOn: payment.due_on! });
    if (payments.length === 0 && !item.done_at && item.due_on && item.due_on <= limit) entries.push({ item, payment: null, dueOn: item.due_on });
  }
  return entries.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

export type GuestLite = { people: number; status: "pending" | "yes" | "no" };

export function guestCounts(guests: GuestLite[]) {
  const sum = (status?: GuestLite["status"]) => guests.filter((g) => !status || g.status === status).reduce((s, g) => s + g.people, 0);
  return { total: sum(), yes: sum("yes"), pending: sum("pending"), no: sum("no") };
}

// ---------- Days ----------

/** Every day of the planning, plus days outside it that already have something on them. */
export function planningDays(startsOn: string, endsOn: string, extra: string[] = []): string[] {
  const days = new Set(extra);
  const length = Math.min(MAX_DAYS, Math.max(0, daysBetween(startsOn, endsOn)));
  for (let i = 0; i <= length; i += 1) days.add(addDays(startsOn, i));
  return [...days].sort();
}

/** "15, 16 e 17/03": days of one month share it; a list across months names each one. */
export function daysList(days: string[]): string {
  if (days.length === 0) return "";
  const sorted = [...days].sort();
  const labels = sorted.map((day, i) => (i < sorted.length - 1 && monthOf(sorted[i + 1]) === monthOf(day) ? String(Number(day.slice(8, 10))) : formatDayShort(day)));
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

const weekdayShort = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

/** "sex" */
export function weekday(date: string): string {
  return weekdayShort.format(utc(date)).replace(".", "").slice(0, 3);
}

/** "sex 12/03", short enough for a select on a phone. */
export function formatDayPicker(date: string): string {
  return `${weekday(date)} ${formatDayShort(date)}`;
}

function fullDate(date: string): string {
  return `${formatDayShort(date)}/${date.slice(0, 4)}`;
}

/** "12 a 18/03/2027", "28/02 a 03/03/2027", "Sáb, 27/02/2027". */
export function rangeShort(startsOn: string, endsOn: string): string {
  if (startsOn === endsOn) {
    const w = weekday(startsOn);
    return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${fullDate(startsOn)}`;
  }
  if (monthOf(startsOn) === monthOf(endsOn)) return `${Number(startsOn.slice(8, 10))} a ${fullDate(endsOn)}`;
  return `${startsOn.slice(0, 4) === endsOn.slice(0, 4) ? formatDayShort(startsOn) : fullDate(startsOn)} a ${fullDate(endsOn)}`;
}

/** "12 a 18 de março", "28 de fevereiro a 3 de março", "27 de fevereiro". */
export function rangeLong(startsOn: string, endsOn: string): string {
  const day = (d: string) => String(Number(d.slice(8, 10)));
  const withMonth = (d: string) => `${day(d)} de ${monthName.format(utc(d))}`;
  if (startsOn === endsOn) return withMonth(startsOn);
  return monthOf(startsOn) === monthOf(endsOn) ? `${day(startsOn)} a ${withMonth(endsOn)}` : `${withMonth(startsOn)} a ${withMonth(endsOn)}`;
}

/** "em 107 dias", "amanhã", "é hoje", "acontecendo agora". */
export function countdown(startsOn: string, endsOn: string, today: string): string {
  const days = daysBetween(today, startsOn);
  if (days > 1) return `em ${days} dias`;
  if (days === 1) return "amanhã";
  if (endsOn < today) return "já aconteceu";
  return startsOn === endsOn ? "é hoje" : "acontecendo agora";
}

/** "março": the month of a date, by name. */
export function monthWord(date: string): string {
  return monthName.format(utc(date));
}

// ---------- Schedule ----------

/** "08:40:00" from the database to "08:40". */
export function timeLabel(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

/** "15h", "15h30": a time inside a sentence. */
export function hourLabel(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}

/** "2 h", "1 h 30", "45 min". */
export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
}

/** Stops in the order of the day: by time, those without a time last. */
export function byTime<T extends { at_time: string | null; position: number }>(stops: T[]): T[] {
  return [...stops].sort((a, b) => (a.at_time ?? "99").localeCompare(b.at_time ?? "99") || a.position - b.position);
}

/**
 * What changes in `position` when the items named in `order` are put in that order. They share the
 * places they already had, so the others stay where they are. `all` comes in its current order.
 */
export function movedPositions(all: Array<{ id: string; position: number }>, order: string[]): Array<{ id: string; position: number }> {
  const current = new Map(all.map((i) => [i.id, i.position]));
  const named = new Set(order.filter((id) => current.has(id)));
  const queue = [...named];
  let last = -1;
  return all.flatMap((slot) => {
    const id = named.has(slot.id) ? queue.shift()! : slot.id;
    // Two items can hold the same position; from here on they do not.
    last = Math.max(slot.position, last + 1);
    return current.get(id) === last ? [] : [{ id, position: last }];
  });
}

export function mapSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Walking route through the day's addresses (Google Maps takes at most nine stops in between). */
export function mapRouteUrl(addresses: string[]): string | null {
  const points = addresses.filter((a, i) => i === 0 || a !== addresses[i - 1]);
  if (points.length === 0) return null;
  if (points.length === 1) return mapSearchUrl(points[0]);
  const params = new URLSearchParams({ api: "1", origin: points[0], destination: points[points.length - 1], travelmode: "walking" });
  const between = points.slice(1, -1).slice(0, 9);
  if (between.length > 0) params.set("waypoints", between.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

// ---------- Files ----------

export const FILE_LIMIT_BYTES = 10 * 1024 * 1024;
export type FileMime = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
export const FILE_EXTENSION: Record<FileMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Real type of a file from its first bytes; its name and the type sent by the browser are not trusted. */
export function sniffFile(bytes: Uint8Array): FileMime | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && text(1, 4) === "PNG") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(0, 5) === "%PDF-") return "application/pdf";
  return null;
}
