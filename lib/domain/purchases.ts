// Compras: purchase plans, product links and shopping lists. Pure functions only.
import { addDays, addMonths, daysBetween, formatDayShort, instantToDate, monthBounds, monthOf } from "./dates";
import { decimalToCents } from "./money";
import { normalizeText } from "./normalize";

export type PlanKind = "fixed" | "weekly" | "unforeseen" | "big";
export const PLAN_KINDS: PlanKind[] = ["fixed", "weekly", "unforeseen", "big"];
export const PLAN_KIND_LABEL: Record<PlanKind, string> = { fixed: "Fixas", weekly: "Semanais", unforeseen: "Imprevistos", big: "Grandes" };
export const PLAN_KIND_ONE: Record<PlanKind, string> = { fixed: "Fixa", weekly: "Semanal", unforeseen: "Imprevisto", big: "Grande" };
export const PLAN_KIND_HINT: Record<PlanKind, string> = {
  fixed: "Todo mês, num dia certo · ex.: compra do mês",
  weekly: "Toda semana · ex.: feira, padaria",
  unforeseen: "Só se acontecer · sai da reserva",
  big: "Juntar dinheiro antes · ex.: geladeira, fogão",
};
export const WEEKDAY_LABEL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export type PlanForMonth = {
  kind: PlanKind;
  status: "active" | "bought" | "archived";
  budget_cents: number | null;
  monthly_saving_cents: number | null;
  weekday: number | null;
};

/** How many times a weekday (0 = domingo) happens in a month. */
export function weekdaysInMonth(month: string, weekday: number): number {
  const { start, end } = monthBounds(month);
  const first = new Date(`${start}T00:00:00Z`).getUTCDay();
  const firstHit = addDays(start, (weekday - first + 7) % 7);
  return Math.floor(daysBetween(firstHit, end) / 7) + 1;
}

/**
 * "Planejado para o mês": fixas at their budget, semanais once per week of the month, grandes at
 * what is set aside each month, imprevistos at what goes into the reserve each month.
 */
export function plannedForMonth(plans: PlanForMonth[], reserveMonthlyCents: number | null, month: string): Record<PlanKind, number> & { total: number } {
  const byKind: Record<PlanKind, number> = { fixed: 0, weekly: 0, unforeseen: reserveMonthlyCents ?? 0, big: 0 };
  for (const plan of plans) {
    if (plan.status !== "active") continue;
    if (plan.kind === "fixed") byKind.fixed += plan.budget_cents ?? 0;
    else if (plan.kind === "weekly") byKind.weekly += (plan.budget_cents ?? 0) * (plan.weekday === null ? 4 : weekdaysInMonth(month, plan.weekday));
    else if (plan.kind === "big") byKind.big += plan.monthly_saving_cents ?? 0;
  }
  return { ...byKind, total: byKind.fixed + byKind.weekly + byKind.unforeseen + byKind.big };
}

/** Week of the month (1-based, weeks start on the 1st), as in "semana 1 de 4". */
export function weekOfMonth(date: string): { week: number; weeks: number } {
  const { end } = monthBounds(monthOf(date));
  return { week: Math.floor((Number(date.slice(8, 10)) - 1) / 7) + 1, weeks: Math.ceil(Number(end.slice(8, 10)) / 7) };
}

/** Start (inclusive) of the 7-day window that ends today: "esta semana" for semanais. */
export function weekStart(today: string): string {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, -weekday);
}

/** Next date of a fixed plan's day in or after `today` (day 31 falls back to the month's last day). */
export function nextDayOfMonth(today: string, day: number): string {
  const inMonth = (month: string) => {
    const { end } = monthBounds(month);
    return `${month}-${String(Math.min(day, Number(end.slice(8, 10)))).padStart(2, "0")}`;
  };
  const thisMonth = inMonth(monthOf(today));
  return thisMonth >= today ? thisMonth : inMonth(monthOf(addMonths(`${monthOf(today)}-01`, 1)));
}

const monthShortYear = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });

/** "mar/2027": the month when `remaining` is reached setting aside `monthly` from this month on. */
export function readyMonth(remainingCents: number, monthlyCents: number | null, today: string): string | null {
  if (remainingCents <= 0) return monthLabel(monthOf(today));
  if (!monthlyCents || monthlyCents <= 0) return null;
  const months = Math.ceil(remainingCents / monthlyCents);
  return monthLabel(monthOf(addMonths(`${monthOf(today)}-01`, months)));
}

export function monthLabel(month: string): string {
  return monthShortYear.format(new Date(`${month}-01T00:00:00Z`)).replace(".", "").replace(" de ", "/");
}

export type LinkPrice = { id: string; price_cents: number | null };

/** The cheapest link with a known price. */
export function cheapest<T extends LinkPrice>(links: T[]): T | null {
  return links.reduce<T | null>((best, link) => (link.price_cents !== null && (best === null || link.price_cents < (best.price_cents ?? Infinity)) ? link : best), null);
}

/** Price range of the links of a "tipo de produto", and how many fit under the ceiling. */
export function priceRange(links: LinkPrice[], ceilingCents: number | null) {
  const prices = links.map((l) => l.price_cents).filter((p): p is number => p !== null);
  if (prices.length === 0) return null;
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    count: prices.length,
    fits: ceilingCents === null ? prices.length : prices.filter((p) => p <= ceilingCents).length,
  };
}

export type PricePoint = { checked_on: string; price_cents: number };

/**
 * Lowest price per day across the links (what the person would pay that day), oldest first, and
 * the change against the lowest price `days` ago (negative = cheaper now).
 */
export function lowestByDay(points: PricePoint[]): PricePoint[] {
  const byDay = new Map<string, number>();
  for (const p of points) byDay.set(p.checked_on, Math.min(byDay.get(p.checked_on) ?? Infinity, p.price_cents));
  return [...byDay].map(([checked_on, price_cents]) => ({ checked_on, price_cents })).sort((a, b) => a.checked_on.localeCompare(b.checked_on));
}

export function priceChange(points: PricePoint[], today: string, days = 30): number | null {
  const series = lowestByDay(points);
  if (series.length < 2) return null;
  const current = series[series.length - 1].price_cents;
  const cutoff = addDays(today, -days);
  // The price that was in force `days` ago: the last point on or before the cutoff, else the first.
  const before = [...series].reverse().find((p) => p.checked_on <= cutoff) ?? series[0];
  if (before === series[series.length - 1]) return null;
  const delta = current - before.price_cents;
  return delta === 0 ? null : delta;
}

// ---------- Stores and product pages ----------

const STORES: Array<[RegExp, string]> = [
  [/(^|\.)(magazineluiza|magalu)\./, "Magalu"],
  [/(^|\.)casasbahia\./, "Casas Bahia"],
  [/(^|\.)pontofrio\./, "Ponto"],
  [/(^|\.)extra\.com/, "Extra"],
  [/(^|\.)amazon\./, "Amazon"],
  [/(^|\.)(mercadolivre|mercadolibre)\./, "Mercado Livre"],
  [/(^|\.)americanas\./, "Americanas"],
  [/(^|\.)submarino\./, "Submarino"],
  [/(^|\.)shopee\./, "Shopee"],
  [/(^|\.)kabum\./, "KaBuM!"],
  [/(^|\.)fastshop\./, "Fast Shop"],
  [/(^|\.)leroymerlin\./, "Leroy Merlin"],
  [/(^|\.)carrefour\./, "Carrefour"],
  [/(^|\.)aliexpress\./, "AliExpress"],
  [/(^|\.)shein\./, "Shein"],
  [/(^|\.)netshoes\./, "Netshoes"],
  [/(^|\.)centauro\./, "Centauro"],
  [/(^|\.)tokstok\./, "Tok&Stok"],
  [/(^|\.)mobly\./, "Mobly"],
  [/(^|\.)madeiramadeira\./, "MadeiraMadeira"],
  [/(^|\.)drogasil\./, "Drogasil"],
  [/(^|\.)drogaraia\./, "Droga Raia"],
  [/(^|\.)petz\./, "Petz"],
  [/(^|\.)cobasi\./, "Cobasi"],
];

/** "Magalu" for magazineluiza.com.br; otherwise the site's own name from its host. */
export function storeName(url: string): string {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "Loja";
  }
  for (const [pattern, name] of STORES) if (pattern.test(host)) return name;
  const parts = host.replace(/^www\d?\./, "").split(".");
  const label = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[0];
  return (label.charAt(0).toUpperCase() + label.slice(1)).slice(0, 60) || "Loja";
}

/** Two letters for the store mark: "Mg" Magalu, "CB" Casas Bahia, "Am" Amazon. */
export function storeInitials(store: string): string {
  const words = store.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const word = words[0] ?? "?";
  return word.charAt(0).toUpperCase() + (word.charAt(1) ?? "").toLowerCase();
}

/** Accepts only http(s) URLs a person would paste; strips tracking fragments. */
export function cleanProductUrl(input: string): string | null {
  const text = input.trim();
  const candidate = /^https?:\/\//i.test(text) ? text : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(text) ? `https://${text}` : null;
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    url.hash = "";
    const out = url.toString();
    return out.length <= 2000 ? out : null;
  } catch {
    return null;
  }
}

export type ProductPreview = { title: string | null; imageUrl: string | null; priceCents: number | null; store: string };

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function metaContent(html: string, keys: string[]): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (!key || !keys.includes(key)) continue;
    const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(tag);
    const value = content?.[1] ?? content?.[2];
    if (value?.trim()) return decodeEntities(value.trim());
  }
  return null;
}

/** "3.899,00", "3899.00", "R$ 3.899" → cents. */
export function priceTextToCents(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  if (typeof text === "number") return Number.isFinite(text) && text > 0 ? decimalToCents(text) : null;
  const clean = text.replace(/[^\d.,]/g, "");
  if (!clean) return null;
  let normalized: string;
  if (clean.includes(",") && clean.includes(".")) {
    normalized = clean.lastIndexOf(",") > clean.lastIndexOf(".") ? clean.replace(/\./g, "").replace(",", ".") : clean.replace(/,/g, "");
  } else if (clean.includes(",")) {
    normalized = clean.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(clean)) {
    normalized = clean.replace(/\./g, "");
  } else {
    normalized = clean;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const cents = decimalToCents(normalized);
  return cents > 0 && cents < 100_000_000_00 ? cents : null;
}

type JsonLd = Record<string, unknown>;

function jsonLdProducts(html: string): JsonLd[] {
  const out: JsonLd[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const obj = node as JsonLd;
    const type = obj["@type"];
    if (type === "Product" || (Array.isArray(type) && type.includes("Product"))) out.push(obj);
    if (obj["@graph"]) visit(obj["@graph"]);
  };
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(match[1].trim()));
    } catch {
      // Stores often ship broken JSON-LD; the meta tags are the fallback.
    }
  }
  return out;
}

function offerPrice(offers: unknown): number | null {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  const prices = list
    .map((o) => {
      const offer = o as JsonLd;
      return priceTextToCents((offer.price ?? offer.lowPrice ?? (offer.priceSpecification as JsonLd | undefined)?.price) as string | number | undefined);
    })
    .filter((p): p is number => p !== null);
  return prices.length ? Math.min(...prices) : null;
}

function imageOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return imageOf(value[0]);
  if (value && typeof value === "object") return imageOf((value as JsonLd).url);
  return null;
}

function httpsImage(src: string | null, base: string): string | null {
  if (!src) return null;
  try {
    const url = new URL(src, base);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" && url.toString().length <= 2000 ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Reads name, photo and price from a product page: JSON-LD Product first, then Open Graph tags. */
export function parseProductPage(html: string, url: string): ProductPreview {
  const product = jsonLdProducts(html)[0];
  const title =
    (typeof product?.name === "string" ? decodeEntities(product.name) : null) ??
    metaContent(html, ["og:title", "twitter:title"]) ??
    (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ? decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)![1]) : null);
  const price =
    offerPrice(product?.offers) ??
    priceTextToCents(metaContent(html, ["product:price:amount", "og:price:amount", "price", "twitter:data1"]));
  const image = httpsImage(imageOf(product?.image) ?? metaContent(html, ["og:image", "og:image:secure_url", "twitter:image"]), url);
  const cleanTitle = title?.replace(/\s+/g, " ").trim().slice(0, 160) || null;
  return { title: cleanTitle, imageUrl: image, priceCents: price, store: storeName(url) };
}

// ---------- Linking a debit to a list or plan ----------

export type DebitCandidate = { id: string; amount_cents: number; transaction_date: string; merchant: string | null };

/**
 * Debits that look like the purchase: close in date to when it should happen and close in value to
 * the estimate. Best first; at most `limit`.
 */
export function rankDebits<T extends DebitCandidate>(debits: T[], target: { date: string; cents: number | null; merchantHint?: string | null }, limit = 5): T[] {
  const hint = target.merchantHint ? normalizeText(target.merchantHint) : "";
  const scored = debits
    .map((d) => {
      const days = Math.abs(daysBetween(d.transaction_date, target.date));
      const ratio = target.cents ? d.amount_cents / target.cents : 1;
      if (days > 20 || ratio < 0.5 || ratio > 1.6) return null;
      let score = 1 - days / 20 + (1 - Math.min(1, Math.abs(1 - ratio) * 2));
      if (hint && d.merchant && normalizeText(d.merchant).includes(hint)) score += 0.5;
      return { d, score };
    })
    .filter((x): x is { d: T; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || b.d.transaction_date.localeCompare(a.d.transaction_date));
  return scored.slice(0, limit).map((x) => x.d);
}

export type ListItemLite = { status: "todo" | "cart" | "bought" | "gift"; estimate_cents: number | null; price_cents: number | null };

/** Totals of a list: estimate of everything, what is in the cart or bought, what is left. */
/** Second line of an item: "2 jogos · Ana comprou em 12/12", "Tia Lúcia, em 20/12". */
export function itemDetail(item: { status: ListItemLite["status"]; quantity: string | null; note: string | null; bought_at: string | null }, buyer?: string): string {
  const on = item.bought_at ? formatDayShort(instantToDate(item.bought_at)) : null;
  return [
    item.quantity,
    item.status === "bought" && on ? (buyer ? `${buyer} comprou em ${on}` : `comprado em ${on}`) : null,
    item.status === "gift" ? [item.note ?? "Ganhamos", on ? `em ${on}` : null].filter(Boolean).join(item.note ? ", " : " ") : null,
  ].filter(Boolean).join(" · ");
}

export function listTotals(items: ListItemLite[]) {
  const est = (i: ListItemLite) => i.price_cents ?? i.estimate_cents ?? 0;
  const done = items.filter((i) => i.status === "cart" || i.status === "bought");
  const left = items.filter((i) => i.status === "todo");
  return {
    count: items.length,
    estimateCents: items.filter((i) => i.status !== "gift").reduce((s, i) => s + est(i), 0),
    doneCount: done.length,
    doneCents: done.reduce((s, i) => s + est(i), 0),
    gifts: items.filter((i) => i.status === "gift").length,
    leftCount: left.length,
    leftCents: left.reduce((s, i) => s + est(i), 0),
  };
}
