import { z } from "zod";

import { addDays, addMonths, isIsoDate } from "./dates";
import { decimalToCents, parseBRL } from "./money";
import { normalizeText } from "./normalize";

export type TransactionDraft = {
  type: "credit" | "debit";
  amountCents: number;
  description: string;
  date: string;
  tagHint: string | null;
};

export type QueryKind = "summary" | "upcoming" | "balance" | "subscriptions" | "recent" | "investments" | "goals";

export type ListItemDraft = { name: string; quantity: string | null };

export type GuestDraft = { name: string; people: number };
export type PlanFilter = "trip" | "event" | "party";

export type Intent =
  | { kind: "help" }
  | { kind: "plans"; name?: string; filter?: PlanFilter }
  | { kind: "plan_items"; plan: string | null; items: string[] }
  | { kind: "plan_done"; plan: string | null; item: string }
  | { kind: "plan_guests"; plan: string | null; guests: GuestDraft[] }
  | { kind: "guest_answer"; guest: string; answer: "yes" | "no" }
  | { kind: "site" }
  | { kind: "lists"; name?: string }
  | { kind: "new_list"; name: string; listKind: "market" | "diverse"; space: "meu" | "nosso" | null; items: ListItemDraft[] }
  | { kind: "add_items"; list: string; items: ListItemDraft[] }
  | { kind: "link"; code: string }
  | { kind: "query"; query: QueryKind; arg?: string }
  | { kind: "transaction"; draft: TransactionDraft }
  | { kind: "needs_ai" }
  | { kind: "unknown" };

const DEBIT_VERBS = ["gastei", "paguei", "comprei", "gasto", "despesa", "saida", "debito", "pago", "pagamento", "-"];
const CREDIT_VERBS = ["recebi", "ganhei", "entrou", "entrada", "receita", "credito", "deposito", "+"];
const CONNECTORS = /^(?:(?:no|na|nos|nas|em|com|de|do|da|pra|para|pro|pelo|pela|o|a|um|uma)\s+)+/;
const AMOUNT = /(?:r\$\s*)?(\d[\d.,]*(?:\s*(?:k|mil))?)(?:\s*reais)?/;

const QUERIES: Array<{ query: QueryKind; words: string[] }> = [
  { query: "balance", words: ["saldo", "quanto tenho", "saldos"] },
  { query: "summary", words: ["resumo", "gastos do mes", "relatorio", "extrato do mes", "balanco"] },
  { query: "upcoming", words: ["contas", "proximas contas", "a pagar", "vencimentos", "futuras", "boletos"] },
  { query: "subscriptions", words: ["assinaturas", "assinatura"] },
  { query: "recent", words: ["ultimas", "ultimos", "extrato", "movimentacoes"] },
  { query: "investments", words: ["investimentos", "investimento", "carteira", "patrimonio", "aplicacoes", "rendimentos", "rendimento"] },
  { query: "goals", words: ["metas", "meta", "objetivos"] },
];

// "investimento cdb nubank", "meta viagem": the rest of the message picks one by name.
const NAMED: QueryKind[] = ["investments", "goals"];

/** Pulls a date hint out of the text: "ontem", "anteontem", "hoje", "dia 12", "12/10". */
export function extractDate(text: string, today: string): { date: string; rest: string } {
  const strip = (found: string) => text.replace(found, " ").replace(/\s+/g, " ").trim();
  const relative: Array<[RegExp, number]> = [[/\banteontem\b/, -2], [/\bontem\b/, -1], [/\bhoje\b/, 0]];
  for (const [pattern, offset] of relative) {
    const found = pattern.exec(text);
    if (found) return { date: addDays(today, offset), rest: strip(found[0]) };
  }

  const full = /\b(?:em |no |dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(text);
  if (full) {
    const year = full[3] ? (full[3].length === 2 ? `20${full[3]}` : full[3]) : today.slice(0, 4);
    const candidate = `${year}-${full[2].padStart(2, "0")}-${full[1].padStart(2, "0")}`;
    if (isIsoDate(candidate)) return { date: candidate, rest: strip(full[0]) };
  }

  const dayOnly = /\b(?:no )?dia (\d{1,2})\b/.exec(text);
  if (dayOnly) {
    let candidate = `${today.slice(0, 8)}${dayOnly[1].padStart(2, "0")}`;
    // "dia 28" said on the 3rd means last month.
    if (isIsoDate(candidate) && candidate > today) candidate = addMonths(candidate, -1);
    if (isIsoDate(candidate)) return { date: candidate, rest: strip(dayOnly[0]) };
  }
  return { date: today, rest: text };
}

function cleanDescription(text: string): string {
  return text.replace(CONNECTORS, "").replace(/[.,;!]+$/, "").replace(/\s+/g, " ").trim();
}

/** Parsing runs on accent-free text; this puts the user's own spelling back ("farmacia" -> "Farmácia"). */
function restoreSpelling(description: string, original: string): string {
  const words = original.normalize("NFC").split(/\s+/).map((w) => w.replace(/[.,;!?]+$/, ""));
  const used = new Set<number>();
  const restored = description.split(" ").map((word) => {
    const index = words.findIndex((w, i) => !used.has(i) && normalizeText(w) === word);
    if (index < 0) return word;
    used.add(index);
    return words[index];
  });
  const text = restored.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------- Listas de compras ----------

/** Lowercase, accent-free copy with the same length, so a match position also cuts the original. */
function fold(text: string): string {
  return Array.from(text, (c) => {
    const f = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return f.length === c.length ? f : c;
  }).join("");
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const MARKET = /\b(?:mercado|supermercado|feira|atacad\w*|hortifruti|sacolao|acougue|padaria|compras? do mes|rancho)\b/;
const MAX_ITEMS = 30;

/** "arroz, 2 feijão e 1kg de carne" -> items with an optional leading quantity. */
export function splitItems(text: string): ListItemDraft[] {
  return text
    .split(/[,;\n]|\s+e\s+/i)
    .map((part) => part.trim().replace(/^[-•*·]\s*/, "").replace(/[.!]+$/, "").trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((part) => {
      const q = /^(\d+(?:[.,]\d+)?\s*(?:kg|g|gr|l|lt|ml|un|und|cx|pct|pcts|dz|x)?)\s+(?:de\s+)?(.+)$/i.exec(part);
      const name = (q ? q[2] : part).slice(0, 120);
      return { name: capitalize(name), quantity: q ? q[1].replace(/\s+/g, "").slice(0, 40) : null };
    });
}

function parseListCommand(original: string): Intent | null {
  const text = fold(original);

  if (/^\/?(?:minhas |nossas |as |ver )?listas?(?: de compras?)?$/.test(text)) return { kind: "lists" };

  const create = /^\/?(?:nova|criar|crie|cria|adicionar|adiciona|adicione|add)(?: uma)? lista\b\s*/.exec(text);
  if (create) {
    let rest = original.slice(create[0].length);
    let items: ListItemDraft[] = [];
    const colon = rest.indexOf(":");
    if (colon >= 0) {
      items = splitItems(rest.slice(colon + 1));
      rest = rest.slice(0, colon);
    }
    let folded = fold(rest);
    let space: "meu" | "nosso" | null = null;
    // Only at either end, so "presentes da minha mãe" keeps its name.
    const SPACE_WORDS = "so minha|so pra mim|so para mim|minha|pessoal|nossa|do casal|compartilhada";
    const spaceWord = new RegExp(`^(?:${SPACE_WORDS})\\b\\s*|\\s*\\b(?:${SPACE_WORDS})$`).exec(folded);
    if (spaceWord) {
      space = /nossa|casal|compartilhada/.test(spaceWord[0]) ? "nosso" : "meu";
      rest = (rest.slice(0, spaceWord.index) + rest.slice(spaceWord.index + spaceWord[0].length)).replace(/\s+/g, " ").trim();
      folded = fold(rest);
    }
    const lead = /^(?:de|do|da|para|pra|pro|chamada)\s+/.exec(folded);
    const name = (lead ? rest.slice(lead[0].length) : rest).trim().replace(/[.!]+$/, "").slice(0, 80);
    if (!name) return { kind: "unknown" };
    return { kind: "new_list", name: capitalize(name), listKind: MARKET.test(fold(name)) ? "market" : "diverse", space, items };
  }

  const verb = /^\/?(?:adicionar|adiciona|adicione|add|colocar|coloca|coloque|incluir|inclui|inclua|bota|botar|poe)\s+/.exec(text);
  if (verb) {
    const target = /\s+(?:na|a|em|para a|pra)\s+lista\s+(?:(?:de|do|da)\s+)?/.exec(text.slice(verb[0].length));
    if (target) {
      const at = verb[0].length + target.index;
      const items = splitItems(original.slice(verb[0].length, at));
      const list = original.slice(at + target[0].length).trim();
      if (items.length && list) return { kind: "add_items", list, items };
    }
  }

  const named = /^\/?lista\s+(?:(?:de|do|da)\s+)?/.exec(text);
  if (named) {
    const rest = original.slice(named[0].length);
    const colon = rest.indexOf(":");
    const list = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
    if (!list) return { kind: "lists" };
    if (colon >= 0) {
      const items = splitItems(rest.slice(colon + 1));
      if (items.length) return { kind: "add_items", list, items };
    }
    return /^compras?$/.test(fold(list)) ? { kind: "lists" } : { kind: "lists", name: list };
  }
  return null;
}

// ---------- Planejamentos ----------

const PLAN_WORD = String.raw`(?:plano|planejamento|viagem|festa|evento)`;
const KIND_WORDS: Record<string, PlanFilter> = { viagens: "trip", viagem: "trip", festas: "party", festa: "party", eventos: "event", evento: "event" };

/** "tia lu 3", "Beto (2)", "Família Souza +4": a guest row that may stand for several people. */
export function splitGuests(text: string): GuestDraft[] {
  return text
    .split(/[,;\n]|\s+e\s+(?=[\p{L}])/iu)
    .map((part) => part.trim().replace(/^[-•*·]\s*/, "").replace(/[.!]+$/, "").trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .flatMap((part) => {
      const n = /^(.*?)\s*(?:\(\s*\+?(\d{1,2})\s*\)|\+\s*(\d{1,2})|\s(\d{1,2})(?:\s*pessoas?)?)$/i.exec(part);
      const name = (n ? n[1] : part).trim().slice(0, 80);
      // "+3" is the guest and three more; "(3)" or "3 pessoas" is the whole row.
      const people = n ? (n[3] ? Number(n[3]) + 1 : Number(n[2] ?? n[4])) : 1;
      return name && people >= 1 && people <= 50 ? [{ name: capitalize(name), people }] : [];
    });
}

/** Splits "<what> no plano <name>" into the two parts; the plan is null when it is not said. */
function planTarget(original: string, text: string): { before: string; plan: string | null } {
  const at = new RegExp(String.raw`\s+(?:n[oa]|para (?:o|a)|pr[oa]|do|da|em)\s+${PLAN_WORD}\s+(?:(?:de|do|da)\s+)?`).exec(text);
  if (!at) return { before: original.trim(), plan: null };
  return { before: original.slice(0, at.index).trim(), plan: original.slice(at.index + at[0].length).trim() || null };
}

function parsePlanCommand(original: string): Intent | null {
  const text = fold(original);

  const all = /^\/?(?:meus |nossos |os |ver )?(?:planos|planejamentos)$/.exec(text);
  if (all) return { kind: "plans" };
  const kinds = /^\/?(?:minhas |nossas |as |os |meus |nossos |proximas |proximos )?(viagens|festas|eventos|viagem|festa|evento)$/.exec(text);
  if (kinds) return { kind: "plans", filter: KIND_WORDS[kinds[1]] };

  const add = /^\/?(?:adicionar|adiciona|adicione|add|colocar|coloca|coloque|incluir|inclui|inclua|bota|botar|poe)\s+/.exec(text);
  if (add) {
    const { before, plan } = planTarget(original.slice(add[0].length), text.slice(add[0].length));
    if (plan) {
      const items = splitItems(before).map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name));
      if (items.length) return { kind: "plan_items", plan, items };
    }
  }

  const done = /^\/?(?:feito|feita|fiz|ja fiz|pronto|pronta|ok|marcar|marca|marque|concluir|conclui|conclua|resolvido|resolvida)\s+/.exec(text);
  if (done) {
    const rest = original.slice(done[0].length).replace(/\s+como\s+(?:feit[oa]|pront[oa]|conclu[ií]d[oa])\s*$/i, "");
    const { before, plan } = planTarget(rest, fold(rest));
    const item = before.replace(/^(?:o|a)\s+/i, "").replace(/[.!]+$/, "").trim();
    if (item && (plan || /^(?:feit[oa]|fiz|ja fiz|marcar|marca|marque|concluir|conclui|conclua)\s/.test(text))) return { kind: "plan_done", plan, item: item.slice(0, 100) };
  }

  const invite = /^\/?(?:convidar|convida|convide|convidados?|adicionar convidados?|add convidados?)\s*:?\s+/.exec(text);
  if (invite) {
    const { before, plan } = planTarget(original.slice(invite[0].length), text.slice(invite[0].length));
    const guests = splitGuests(before);
    if (guests.length) return { kind: "plan_guests", plan, guests };
  }

  const answer = /^(.{2,80}?)\s+(confirmou|confirmado|confirmada|vem|vai|vai sim|vem sim|nao vem|nao vai|nao pode|recusou|desmarcou)[.!]*$/.exec(text);
  // Only names: "ela vem" or "o salário vem dia 5" are not answers of a guest.
  if (answer && !/\d/.test(answer[1]) && !/^(?:quem|ele|ela|eles|elas|isso|tudo|ninguem|alguem|o|a)$/.test(answer[1])) {
    return { kind: "guest_answer", guest: original.slice(0, answer[1].length).trim(), answer: /nao|recusou|desmarcou/.test(answer[2]) ? "no" : "yes" };
  }

  const named = new RegExp(String.raw`^\/?(?:${PLAN_WORD}|planejamento)\s+(?:(?:de|do|da)\s+)?`).exec(text);
  if (named) {
    const rest = original.slice(named[0].length);
    const colon = rest.indexOf(":");
    const plan = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
    if (!plan) return null;
    if (colon >= 0) {
      const items = splitItems(rest.slice(colon + 1)).map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name));
      if (items.length) return { kind: "plan_items", plan, items };
    }
    // "viagem salvador" is the plan; "festa" alone is the list of parties.
    return { kind: "plans", name: plan };
  }
  return null;
}

/** Deterministic parse of a WhatsApp message. Ambiguous messages with a number go to the AI fallback. */
export function parseMessage(raw: string, today: string): Intent {
  const original = raw.trim();
  const text = normalizeText(original);
  if (!text) return { kind: "unknown" };

  if (["ajuda", "menu", "oi", "ola", "/ajuda", "help", "comandos", "?"].includes(text)) return { kind: "help" };
  if (/^\/?(?:o |meu )?(?:site|link|link (?:do )?(?:site|app|apk)|endereco|web|app|aplicativo|(?:baixar|atualizar) (?:o )?app|app novo|nova versao(?: do app)?|apk)$/.test(text)) return { kind: "site" };

  const link = /^vincular\s+([a-z0-9-]{6,16})$/i.exec(original.trim());
  if (link) return { kind: "link", code: link[1].toUpperCase().replace(/-/g, "") };

  const plan = parsePlanCommand(original.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n"));
  if (plan) return plan;

  const list = parseListCommand(original.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n"));
  if (list) return list;

  for (const q of QUERIES) {
    const word = q.words.find((w) => text === w || text === `/${w}` || text.startsWith(`${w} `) || text.startsWith(`meu ${w}`) || text.startsWith(`meus ${w}`) || text.startsWith(`minha ${w}`) || text.startsWith(`minhas ${w}`));
    if (word) {
      if (NAMED.includes(q.query)) {
        const arg = text.replace(/^(?:meus?|minhas?)\s+/, "").replace(/^\//, "").slice(word.length).trim().replace(CONNECTORS, "").trim();
        // "investimentos do mes" or "metas do casal" are still the list.
        if (arg && !/^(?:mes|deste mes|este mes|casal|nossas?|nossos?|minhas?|meus?)$/.test(arg)) return { kind: "query", query: q.query, arg };
      }
      return { kind: "query", query: q.query };
    }
  }

  const tagMatch = /#([\p{L}\d_-]+)/u.exec(original);
  const tagHint = tagMatch ? tagMatch[1] : null;
  const withoutTag = tagMatch ? text.replace(normalizeText(tagMatch[0]), " ").replace(/\s+/g, " ").trim() : text;
  const { date, rest } = extractDate(withoutTag, today);

  const verbs = [...DEBIT_VERBS.map((v) => ({ v, type: "debit" as const })), ...CREDIT_VERBS.map((v) => ({ v, type: "credit" as const }))]
    .sort((a, b) => b.v.length - a.v.length);
  const verb = verbs.find(({ v }) => (v.length === 1 ? rest.startsWith(v) : rest === v || rest.startsWith(`${v} `)));

  if (verb) {
    const afterVerb = rest.slice(verb.v.length).trim();
    const amountFirst = new RegExp(`^${AMOUNT.source}\\s*(.*)$`).exec(afterVerb);
    const amountLast = new RegExp(`^(.*?)\\s+${AMOUNT.source}$`).exec(afterVerb);
    let amountText: string | null = null;
    let description = "";
    if (amountFirst) {
      amountText = amountFirst[1];
      description = amountFirst[2];
    } else if (amountLast) {
      amountText = amountLast[2];
      description = amountLast[1];
    }
    const amountCents = amountText ? parseBRL(amountText) : null;
    if (amountCents) {
      const clean = cleanDescription(description);
      return {
        kind: "transaction",
        draft: {
          type: verb.type,
          amountCents,
          description: clean ? restoreSpelling(clean, original) : verb.type === "credit" ? "Entrada" : "Saída",
          date,
          tagHint,
        },
      };
    }
  }

  return /\d/.test(text) ? { kind: "needs_ai" } : { kind: "unknown" };
}

/** Shape the small local model must return. Anything else is rejected. */
export const aiDraftSchema = z.object({
  tipo: z.enum(["entrada", "saida"]),
  valor: z.union([z.number().positive(), z.string().min(1)]),
  descricao: z.string().trim().min(1).max(120),
  categoria: z.string().trim().max(40).nullish(),
  data: z.string().nullish(),
});

/** Validates untrusted model output into a draft, or null when it does not hold up. */
export function draftFromAi(output: unknown, today: string): TransactionDraft | null {
  const parsed = aiDraftSchema.safeParse(output);
  if (!parsed.success) return null;
  const { tipo, valor, descricao, categoria, data } = parsed.data;
  let amountCents: number | null;
  try {
    amountCents = typeof valor === "number" ? decimalToCents(valor) : parseBRL(valor);
  } catch {
    amountCents = null;
  }
  if (!amountCents || amountCents <= 0 || amountCents > 100_000_000_00) return null;
  const date = data && isIsoDate(data) && data <= addDays(today, 1) && data >= addDays(today, -366) ? data : today;
  return {
    type: tipo === "entrada" ? "credit" : "debit",
    amountCents,
    description: descricao.replace(/[\r\n\t]+/g, " ").slice(0, 120),
    date,
    tagHint: categoria ?? null,
  };
}
