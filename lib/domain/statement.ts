import { decimalToCents } from "./money";
import { normalizeText } from "./normalize";

// Reading bank statements the person downloaded from the bank app: OFX (the best: dates, amounts
// and ids are separate fields), CSV (columns vary by bank; unknown layouts are mapped once) and
// PDF (text lines read with a pattern; the person reviews before saving). Pure functions only.

export type StatementFormat = "ofx" | "csv" | "pdf";

/** One line of the statement. `amountCents` is signed: positive came in, negative went out. */
export type StatementEntry = {
  date: string;
  description: string;
  amountCents: number;
  balanceCents: number | null;
  /** Stable id of the line, so importing the same file (or an overlapping period) twice adds nothing. */
  ref: string;
  /** PDF lines whose direction was guessed from the words: shown for review. */
  uncertain?: boolean;
};

export type CsvMapping = {
  header: boolean;
  date: number;
  description: number;
  amount: number;
  balance: number | null;
  /** Card statements list purchases as positive numbers. */
  invert: boolean;
};

export type ParsedStatement = {
  format: StatementFormat;
  bankName: string | null;
  bankCode: string | null;
  accountLast4: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  balanceCents: number | null;
  entries: StatementEntry[];
  /** CSV cells (or PDF lines), kept while the columns are not known. */
  table: string[][] | null;
  mapping: CsvMapping | null;
  /** False when the CSV columns were guessed from the content: the person confirms them. */
  knownLayout: boolean;
};

export const MAX_STATEMENT_BYTES = 10 * 1024 * 1024;

// ---------- banks ----------

// COMPE codes of the banks people use most, as OFX files report them in <BANKID>.
const BANK_CODES: Record<string, string> = {
  "001": "Banco do Brasil", "033": "Santander", "041": "Banrisul", "070": "BRB", "077": "Inter", "102": "XP", "104": "Caixa",
  "197": "Stone", "208": "BTG", "212": "Banco Original", "237": "Bradesco", "260": "Nubank", "280": "Will Bank", "290": "PagBank",
  "323": "Mercado Pago", "336": "C6 Bank", "341": "Itaú", "380": "PicPay", "403": "Cora", "422": "Safra", "623": "Pan",
  "655": "Neon", "735": "Neon", "748": "Sicredi", "756": "Sicoob",
};

const BANK_WORDS: Array<[string, string]> = [
  ["mercado pago", "Mercado Pago"], ["mercadopago", "Mercado Pago"], ["banco do brasil", "Banco do Brasil"], ["nubank", "Nubank"], ["nu pagamentos", "Nubank"],
  ["inter", "Inter"], ["itau", "Itaú"], ["bradesco", "Bradesco"], ["santander", "Santander"], ["caixa", "Caixa"], ["c6", "C6 Bank"],
  ["picpay", "PicPay"], ["pagbank", "PagBank"], ["pagseguro", "PagBank"], ["neon", "Neon"], ["sicoob", "Sicoob"], ["sicredi", "Sicredi"],
  ["btg", "BTG"], ["original", "Banco Original"], ["will", "Will Bank"], ["cora", "Cora"], ["xp", "XP"], ["bb", "Banco do Brasil"],
];

export function bankFromCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const digits = code.replace(/\D/g, "");
  if (!digits) return null;
  return BANK_CODES[digits.slice(-3).padStart(3, "0")] ?? null;
}

/** "Extrato-Inter-out2026.ofx", "extrato_mp_set.csv" -> "Inter", "Mercado Pago". Whole words only. */
export function bankFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const padded = ` ${normalizeText(text).replace(/[^a-z0-9]+/g, " ")} `;
  if (/ mp /.test(padded)) return "Mercado Pago";
  return BANK_WORDS.find(([word]) => padded.includes(` ${word} `))?.[1] ?? null;
}

// ---------- bytes, format ----------

/** UTF-8 when the bytes are valid UTF-8; otherwise Windows-1252, what most Brazilian banks write. */
export function decodeStatement(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function detectFormat(bytes: Uint8Array, fileName: string): StatementFormat | null {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  if (head.startsWith("%PDF")) return "pdf";
  if (/OFXHEADER|<OFX>/i.test(head)) return "ofx";
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".ofx") || lower.endsWith(".qfx")) return "ofx";
  if (lower.endsWith(".pdf")) return null; // named .pdf but not a PDF
  // Text with separators: CSV (also .txt exports).
  if (/[;,\t]/.test(head) && !/[\u0000-\u0008]/.test(head)) return "csv";
  return null;
}

// ---------- values ----------

function validDate(y: number, m: number, d: number): string | null {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "31/10/2026", "31/10/26", "31-10-2026", "2026-10-31", "20261031"; "31/10" needs a year. */
export function parseStatementDate(raw: string, fallbackYear?: number | null): string | null {
  const text = raw.trim().split(/[\sT]/)[0] ?? "";
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})(\d{2})(\d{2})/.exec(text);
  if (m && /^\d{8}/.test(text)) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(text);
  if (m) {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : fallbackYear;
    return year ? validDate(year, Number(m[2]), Number(m[1])) : null;
  }
  return null;
}

/**
 * Signed cents from what banks write: "-1.234,56", "1234.56", "R$ -42,90", "-R$ 42,90", "(42,90)",
 * "42,90 D", "42,90-". Returns null when the text is not an amount.
 */
export function parseSignedAmount(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  let text = raw.replace(/ /g, " ").replace(/\s+/g, "").replace(/R\$/gi, "");
  if (!text) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(text)) {
    sign = -sign;
    text = text.slice(1, -1);
  }
  const dc = /([DC])$/i.exec(text);
  if (dc) {
    if (dc[1].toUpperCase() === "D") sign = -sign;
    text = text.slice(0, -1);
  }
  if (text.endsWith("-")) {
    sign = -sign;
    text = text.slice(0, -1);
  } else if (text.endsWith("+")) {
    text = text.slice(0, -1);
  }
  if (text.startsWith("-")) {
    sign = -sign;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }
  if (!/^\d[\d.,]*$/.test(text)) return null;
  // The decimal separator is the last "," or "." followed by one or two digits.
  const decimals = /[.,](\d{1,2})$/.exec(text);
  const whole = (decimals ? text.slice(0, decimals.index) : text).replace(/[.,]/g, "");
  if (!/^\d+$/.test(whole)) return null;
  const cents = decimalToCents(`${whole}.${decimals?.[1] ?? "0"}`);
  return cents === 0 ? 0 : sign * cents;
}

function lastFour(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : null;
}

/** Stable key of a line without a bank id: same day, amount and words; repeats get a counter. */
function hashRefs(entries: Array<Omit<StatementEntry, "ref"> & { ref?: string }>): StatementEntry[] {
  const seen = new Map<string, number>();
  return entries.map((e) => {
    if (e.ref) return e as StatementEntry;
    const base = `h:${e.date}|${e.amountCents}|${normalizeText(e.description).replace(/[^a-z0-9]+/g, "").slice(0, 40)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...e, ref: n > 1 ? `${base}#${n}` : base };
  });
}

function periodOf(entries: StatementEntry[]) {
  const dates = entries.map((e) => e.date).sort();
  return { start: dates[0] ?? null, end: dates[dates.length - 1] ?? null };
}

// ---------- OFX ----------

function ofxTag(source: string, name: string): string | null {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, "i").exec(source);
  const value = match?.[1]?.trim();
  return value ? value : null;
}

function ofxBlock(source: string, name: string): string | null {
  const match = new RegExp(`<${name}>([\\s\\S]*?)(?:</${name}>|$)`, "i").exec(source);
  return match?.[1] ?? null;
}

export function parseOfx(text: string): ParsedStatement {
  const blocks = text.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  const fitCount = new Map<string, number>();
  const raw: Array<Omit<StatementEntry, "ref"> & { ref?: string }> = [];
  for (const block of blocks) {
    const date = parseStatementDate(ofxTag(block, "DTPOSTED") ?? "");
    const amount = parseSignedAmount(ofxTag(block, "TRNAMT"));
    if (!date || amount === null || amount === 0) continue;
    const memo = ofxTag(block, "MEMO");
    const name = ofxTag(block, "NAME");
    const description = (memo && name && !normalizeText(memo).includes(normalizeText(name)) ? `${name} · ${memo}` : memo || name || ofxTag(block, "TRNTYPE") || "Lançamento").slice(0, 300);
    const fitId = ofxTag(block, "FITID");
    let ref: string | undefined;
    if (fitId) {
      // Some banks repeat FITIDs inside one file; the counter keeps each line.
      const n = (fitCount.get(fitId) ?? 0) + 1;
      fitCount.set(fitId, n);
      ref = `f:${fitId.slice(0, 120)}${n > 1 ? `#${n}` : ""}`;
    }
    raw.push({ date, description, amountCents: amount, balanceCents: null, ref });
  }
  const entries = hashRefs(raw);
  const list = ofxBlock(text, "BANKTRANLIST") ?? text;
  const period = periodOf(entries);
  const ledger = ofxBlock(text, "LEDGERBAL");
  const bankCode = ofxTag(text, "BANKID");
  const org = ofxTag(text, "ORG");
  return {
    format: "ofx",
    bankCode,
    bankName: bankFromCode(bankCode) ?? bankFromText(org) ?? (org ? org.slice(0, 60) : null),
    accountLast4: lastFour(ofxTag(text, "ACCTID")),
    periodStart: parseStatementDate(ofxTag(list, "DTSTART") ?? "") ?? period.start,
    periodEnd: parseStatementDate(ofxTag(list, "DTEND") ?? "") ?? period.end,
    balanceCents: ledger ? parseSignedAmount(ofxTag(ledger, "BALAMT")) : null,
    entries,
    table: null,
    mapping: null,
    knownLayout: true,
  };
}

// ---------- CSV ----------

function splitRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

/** Cells of a CSV export, with the separator (";", ",", tab or "|") found from the first lines. */
export function parseCsvTable(text: string): string[][] {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 15).join("\n");
  let best = { delimiter: ";", score: -1 };
  for (const delimiter of [";", ",", "\t", "|"]) {
    const rows = splitRows(sample, delimiter);
    const counts = rows.map((r) => r.length);
    const common = counts.sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length)[0] ?? 1;
    if (common < 2) continue;
    const score = rows.filter((r) => r.length === common).length * 10 + common;
    if (score > best.score) best = { delimiter, score };
  }
  return splitRows(text, best.delimiter).slice(0, 20000);
}

const isDateCell = (cell: string) => parseStatementDate(cell, 2000) !== null;
const isAmountCell = (cell: string) => /\d/.test(cell) && parseSignedAmount(cell) !== null && !isDateCell(cell);

function headerRole(cell: string): keyof Omit<CsvMapping, "header" | "invert"> | null {
  const text = normalizeText(cell);
  if (!text) return null;
  if (/^(data|date|dt)\b/.test(text)) return "date";
  if (/saldo|balance/.test(text)) return "balance";
  if (/valor|amount|quantia|montante/.test(text)) return "amount";
  if (/descri|histor|lancamento|title|titulo|estabelecimento|detalhe|memo|identifica|movimenta|transa/.test(text)) return "description";
  return null;
}

function columnScore(rows: string[][], col: number, test: (cell: string) => boolean) {
  const cells = rows.map((r) => r[col] ?? "").filter((c) => c !== "");
  return cells.length ? cells.filter(test).length / cells.length : 0;
}

/**
 * Columns of a CSV: from the header when it names them ("Data", "Descrição"/"Histórico", "Valor",
 * "Saldo"), otherwise guessed from the content. `known` is false for a guess: the person confirms.
 */
export function guessCsvMapping(table: string[][]): { mapping: CsvMapping | null; known: boolean } {
  if (table.length === 0) return { mapping: null, known: false };
  const first = table[0];
  const header = !first.some(isDateCell) && first.some((c) => /[a-z]/i.test(c));
  if (header) {
    const roles: Partial<Record<"date" | "description" | "amount" | "balance", number>> = {};
    first.forEach((cell, i) => {
      const role = headerRole(cell);
      if (role && roles[role] === undefined) roles[role] = i;
    });
    if (roles.date !== undefined && roles.description !== undefined && roles.amount !== undefined) {
      const names = first.map((c) => normalizeText(c));
      // Card exports in English (date,title,amount) list purchases as positive numbers.
      const invert = names.includes("title") && names.includes("amount");
      return { mapping: { header: true, date: roles.date, description: roles.description, amount: roles.amount, balance: roles.balance ?? null, invert }, known: true };
    }
  }
  const rows = (header ? table.slice(1) : table).slice(0, 200);
  const width = Math.max(...rows.map((r) => r.length), 0);
  const cols = Array.from({ length: width }, (_, i) => i);
  const date = cols.find((c) => columnScore(rows, c, isDateCell) >= 0.8);
  const numeric = cols.filter((c) => c !== date && columnScore(rows, c, isAmountCell) >= 0.8);
  if (date === undefined || numeric.length === 0) return { mapping: null, known: false };
  const amount = numeric[0];
  const balance = numeric.length > 1 ? numeric[numeric.length - 1] : null;
  const avgLength = (c: number) => rows.reduce((s, r) => s + (r[c]?.length ?? 0), 0) / Math.max(rows.length, 1);
  const text = cols.filter((c) => c !== date && !numeric.includes(c)).sort((a, b) => avgLength(b) - avgLength(a));
  if (text.length === 0) return { mapping: null, known: false };
  return { mapping: { header, date, description: text[0], amount, balance, invert: false }, known: false };
}

/** Lines of a CSV with known columns. Rows without a date or an amount (totals, notes) are skipped. */
export function applyCsvMapping(table: string[][], mapping: CsvMapping): StatementEntry[] {
  const rows = mapping.header ? table.slice(1) : table;
  const raw: Array<Omit<StatementEntry, "ref">> = [];
  for (const row of rows) {
    const date = parseStatementDate(row[mapping.date] ?? "");
    const amount = parseSignedAmount(row[mapping.amount]);
    if (!date || amount === null || amount === 0) continue;
    const balance = mapping.balance !== null ? parseSignedAmount(row[mapping.balance]) : null;
    const description = (row[mapping.description] ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || "Lançamento";
    raw.push({ date, description, amountCents: mapping.invert ? -amount : amount, balanceCents: balance });
  }
  return hashRefs(raw);
}

/** Final balance of a CSV with a balance column: the newest line's (files come in either order). */
export function finalBalance(entries: StatementEntry[]): number | null {
  const withBalance = entries.filter((e) => e.balanceCents !== null);
  if (withBalance.length === 0) return null;
  const descending = entries.length > 1 && entries[0].date > entries[entries.length - 1].date;
  return (descending ? withBalance[0] : withBalance[withBalance.length - 1]).balanceCents;
}

export function parseCsv(text: string, fileName: string): ParsedStatement {
  const table = parseCsvTable(text);
  const { mapping, known } = guessCsvMapping(table);
  const entries = mapping && known ? applyCsvMapping(table, mapping) : [];
  const period = periodOf(entries);
  return {
    format: "csv",
    bankName: bankFromText(fileName),
    bankCode: null,
    accountLast4: null,
    periodStart: period.start,
    periodEnd: period.end,
    balanceCents: finalBalance(entries),
    entries,
    table,
    mapping,
    knownLayout: known,
  };
}

// ---------- PDF (text lines) ----------

const AMOUNT = String.raw`(?:[-+]\s?)?(?:R\$\s?)?[-+]?\s?\d{1,3}(?:\.\d{3})*,\d{2}(?:\s?[DC-])?`;
const LINE = new RegExp(String.raw`^(?:(\d{1,2}/\d{1,2}(?:/\d{2,4})?)\s+)?(.*?\S)\s+(${AMOUNT})(?:\s+(${AMOUNT}))?$`, "i");
const CREDIT_WORDS = /receb|credit|creditad|deposit|estorno|rendiment|salari|devolu|resgate|reembols|cashback|provento/;
const SKIP_WORDS = /^(saldo|total|subtotal|data|lancamentos|extrato|periodo|pagina|agencia|conta|cpf|cnpj|valor)\b/;

/**
 * Statement lines from the text of a PDF. A line holds a date (or continues the previous date), a
 * description and an amount, optionally followed by the balance. When the document writes debits
 * with a minus sign, unsigned amounts are credits; otherwise the direction comes from the words
 * and the line is marked for review.
 */
export function parsePdfLines(lines: string[], fileName: string, today: string): ParsedStatement {
  const text = lines.join("\n");
  const periodMatch = /(\d{2}\/\d{2}\/\d{4})\s*(?:a|até|ate|-|–)\s*(\d{2}\/\d{2}\/\d{4})/i.exec(text);
  const periodStart = periodMatch ? parseStatementDate(periodMatch[1]) : null;
  const periodEnd = periodMatch ? parseStatementDate(periodMatch[2]) : null;
  const yearHint = Number((periodEnd ?? today).slice(0, 4));
  const minusDebits = lines.some((l) => new RegExp(String.raw`(^|\s)(-\s?(R\$\s?)?\d|R\$\s?-\d|\d,\d{2}\s?-$|\d,\d{2}\s?D$)`, "i").test(l.trim()));

  type Raw = { date: string; description: string; amountText: string; balanceText: string | null };
  const found: Raw[] = [];
  let current: string | null = null;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const m = LINE.exec(line);
    if (!m) {
      const onlyDate = /^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/.exec(line);
      if (onlyDate) current = parseStatementDate(onlyDate[1], yearHint) ?? current;
      continue;
    }
    let date = m[1] ? parseStatementDate(m[1], yearHint) : current;
    // dd/mm without a year, past the end of a December-January statement: it is from the year before.
    if (m[1] && date && m[1].split("/").length === 2 && periodEnd && date > periodEnd) date = parseStatementDate(m[1], yearHint - 1);
    if (!date) continue;
    current = date;
    const description = m[2].trim();
    if (SKIP_WORDS.test(normalizeText(description)) || description.length < 2) continue;
    found.push({ date, description, amountText: m[3], balanceText: m[4] ?? null });
  }

  const raw: Array<Omit<StatementEntry, "ref">> = [];
  for (const f of found) {
    const parsed = parseSignedAmount(f.amountText);
    if (parsed === null || parsed === 0) continue;
    const explicit = /[-+]|[DC]\s*$/i.test(f.amountText.replace(/\d/g, ""));
    let amount = parsed;
    let uncertain = false;
    if (!explicit) {
      if (minusDebits) amount = Math.abs(parsed);
      else {
        amount = CREDIT_WORDS.test(normalizeText(f.description)) ? Math.abs(parsed) : -Math.abs(parsed);
        uncertain = true;
      }
    }
    raw.push({ date: f.date, description: f.description.slice(0, 300), amountCents: amount, balanceCents: f.balanceText ? parseSignedAmount(f.balanceText) : null, ...(uncertain ? { uncertain } : {}) });
  }
  const entries = hashRefs(raw);
  const balanceLine = [...lines].reverse().find((l) => /saldo\s+(final|atual|em conta|disponivel|disponível)/i.test(l));
  const balanceText = balanceLine ? new RegExp(`(${AMOUNT})\\s*$`, "i").exec(balanceLine.trim())?.[1] : null;
  const period = periodOf(entries);
  const lastFourMatch = /conta[^\n\d]{0,20}([\d.-]{4,})/i.exec(text);
  return {
    format: "pdf",
    bankName: bankFromText(fileName) ?? bankFromText(lines.slice(0, 12).join(" ")),
    bankCode: null,
    accountLast4: lastFour(lastFourMatch?.[1]),
    periodStart: periodStart ?? period.start,
    periodEnd: periodEnd ?? period.end,
    balanceCents: (balanceText ? parseSignedAmount(balanceText) : null) ?? finalBalance(entries),
    entries,
    table: null,
    mapping: null,
    knownLayout: true,
  };
}

// ---------- totals and review ----------

export type StatementTotals = {
  inCents: number;
  outCents: number;
  startCents: number | null;
  endCents: number | null;
  /** true: the balances line by line agree with the amounts (nothing missing); null: no balances. */
  consistent: boolean | null;
};

export function statementTotals(entries: StatementEntry[], endBalance: number | null): StatementTotals {
  const inCents = entries.filter((e) => e.amountCents > 0).reduce((s, e) => s + e.amountCents, 0);
  const outCents = entries.filter((e) => e.amountCents < 0).reduce((s, e) => s - e.amountCents, 0);
  const startCents = endBalance === null ? null : endBalance - (inCents - outCents);
  let consistent: boolean | null = null;
  const all = entries.length > 1 && entries.every((e) => e.balanceCents !== null);
  if (all) {
    const asc = entries.every((e, i) => i === 0 || e.balanceCents === (entries[i - 1].balanceCents as number) + e.amountCents);
    const desc = entries.every((e, i) => i === 0 || entries[i - 1].balanceCents === (e.balanceCents as number) + entries[i - 1].amountCents);
    consistent = asc || desc;
  }
  return { inCents, outCents, startCents, endCents: endBalance, consistent };
}

/** What the Prumo already has around the statement period, for the "já no Prumo" check. */
export type ExistingFact = { id: string; date: string; amountCents: number; ref: string | null; label: string; source: string };

export type MatchedEntry = { index: number; existing: ExistingFact | null };

/**
 * Pairs each line with what is already in the Prumo: first the same line imported before (same
 * ref), then a fact with the same signed amount within two days (e.g. typed on WhatsApp). Each fact
 * pairs with one line at most.
 */
export function matchExisting(entries: StatementEntry[], facts: ExistingFact[]): MatchedEntry[] {
  const used = new Set<string>();
  const byRef = new Map(facts.filter((f) => f.ref).map((f) => [f.ref as string, f]));
  const result: MatchedEntry[] = entries.map((e, index) => {
    const same = byRef.get(e.ref);
    if (same && !used.has(same.id)) {
      used.add(same.id);
      return { index, existing: same };
    }
    return { index, existing: null };
  });
  const dayMs = 86_400_000;
  for (const item of result) {
    if (item.existing) continue;
    const e = entries[item.index];
    const at = Date.parse(e.date);
    const candidates = facts
      .filter((f) => !used.has(f.id) && f.amountCents === e.amountCents && Math.abs(Date.parse(f.date) - at) <= 2 * dayMs)
      .sort((a, b) => Math.abs(Date.parse(a.date) - at) - Math.abs(Date.parse(b.date) - at));
    if (candidates[0]) {
      used.add(candidates[0].id);
      item.existing = candidates[0];
    }
  }
  return result;
}

export const STALE_STATEMENT_DAYS = 35;

/** Steps to download the statement in the bank app, for the help card. */
export function statementHelp(bank: string | null): { bank: string; steps: string[] } {
  switch (bank) {
    case "Inter":
      return { bank, steps: ["No app do Inter, abra Extrato.", "Toque em Exportar e escolha o período.", "Escolha OFX (ou PDF) e compartilhe o arquivo com o Prumo."] };
    case "Mercado Pago":
      return { bank, steps: ["No app do Mercado Pago, toque em Sua atividade (ou Extrato).", "Toque no ícone de download e escolha o período.", "Escolha planilha (CSV) ou PDF e mande o arquivo para o Prumo."] };
    case "Nubank":
      return { bank, steps: ["No app do Nubank, abra a conta e toque em Extrato (ou Pedir extrato).", "Escolha o período e o formato OFX ou CSV.", "O arquivo chega por e-mail; baixe e mande para o Prumo."] };
    case "Caixa":
      return { bank, steps: ["No app da Caixa, abra Extrato.", "Escolha o mês e toque em Salvar ou Compartilhar.", "Escolha OFX quando aparecer; se não, o PDF serve."] };
    default:
      return { bank: bank ?? "seu banco", steps: ["No app ou site do banco, abra o Extrato da conta.", "Procure Exportar, Baixar ou Compartilhar e escolha o período.", "Prefira OFX; se não houver, CSV (planilha) ou PDF."] };
  }
}
