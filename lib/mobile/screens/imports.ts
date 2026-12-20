import "server-only";

import { notFound, redirect } from "next/navigation";

import { getHousehold } from "@/lib/application/household";
import { accountChoices, buildReview, getImport, guessForColumns, listStatementAccounts, previewMapping } from "@/lib/application/statement-import";
import { requireUser } from "@/lib/auth/session";
import { addMonths, formatMonthLong, monthOf } from "@/lib/domain/dates";
import { statementHelp } from "@/lib/domain/statement";

// Data of the "Importar extratos" screens, shared by the web pages and the app (/api/mobile/screen).

const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const dayYear = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dateLabel = (iso: string | null) => (iso ? dayYear.format(new Date(`${iso}T12:00:00Z`)) : null);

export const VISIBILITY_TEXT = { private: "Só eu vejo", totals: "Só totais", details: "Com detalhes" } as const;

/** "01/10 a 31/10/2026", or one date. */
export function periodLabel(start: string | null, end: string | null) {
  if (!start || !end) return dateLabel(start ?? end) ?? "Período não informado";
  if (start === end) return dateLabel(start) as string;
  return `${(dateLabel(start) as string).slice(0, 5)} a ${dateLabel(end)}`;
}

/** "outubro" for a statement inside one month, else "01/10 a 15/11/2026". */
function monthOrPeriod(start: string | null, end: string | null) {
  if (start && end && monthOf(start) === monthOf(end)) return formatMonthLong(monthOf(end)).split(" ")[0].toLowerCase();
  return periodLabel(start, end);
}

// ---------- /settings/import ----------

export async function importList() {
  const { user } = await requireUser();
  const [accounts, household] = await Promise.all([listStatementAccounts(user.id), getHousehold(user.id)]);
  return {
    partnerName: household?.partner?.name ?? null,
    accounts: accounts.map((a) => ({
      ...a,
      importedOn: day.format(new Date(a.importedAt)),
      visibilityLabel: VISIBILITY_TEXT[a.visibility],
    })),
    help: statementHelp(accounts[0]?.institution ?? null),
  };
}

async function loadImport(id: string) {
  const { user } = await requireUser();
  const row = await getImport(user.id, id);
  if (!row) notFound();
  return { user, row };
}

// ---------- /settings/import/[id] ----------

export async function importDraft(params: Record<string, string>) {
  const { user, row } = await loadImport(params.id);
  if (row.status !== "draft") redirect(`/settings/import/${row.id}/done`);
  const { accounts, suggested } = await accountChoices(user.id, row);
  const known = row.format !== "csv" || Boolean(row.mapping?.known);
  return {
    id: row.id,
    fileName: row.file_name,
    sizeLabel: row.file_size >= 1024 * 1024 ? `${(row.file_size / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(row.file_size / 1024))} KB`,
    format: row.format,
    known,
    recognized: {
      bank: row.bank_name,
      last4: row.account_last4,
      period: known ? periodLabel(row.period_start, row.period_end) : null,
      count: known ? row.entries.length : null,
      balanceCents: row.statement_balance_cents,
    },
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      institution: a.institution,
      last4: a.card_last4,
      note: a.id === suggested && a.importedBefore ? "Mesma conta do último extrato" : a.importedBefore ? "Já recebeu extratos" : a.pluggy_item_id ? "Open Finance" : a.is_manual ? "Conta manual" : null,
    })),
    suggested: suggested ?? "new",
    newAccountName: `${row.bank_name ?? "Conta"} · conta${row.account_last4 ? ` •• ${row.account_last4}` : ""}`,
  };
}

// ---------- /settings/import/[id]/columns ----------

const letter = (i: number) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "");

export async function importColumns(params: Record<string, string>, search: Record<string, string>) {
  const { row } = await loadImport(params.id);
  if (row.status !== "draft") redirect(`/settings/import/${row.id}/done`);
  if (row.format !== "csv" || !row.raw_table) redirect(`/settings/import/${row.id}/review`);
  const table = row.raw_table;
  const width = Math.max(...table.map((r) => r.length), 0);
  const guess = guessForColumns(row);
  // The person may try another combination (?date=0&description=1…): the note shows what it reads.
  const pick = (key: string, fallback: number | null) => (search[key] !== undefined ? (search[key] === "" ? null : Number(search[key])) : fallback);
  const mapping = {
    header: search.header !== undefined ? search.header === "1" : guess.header,
    date: pick("date", guess.date) ?? 0,
    description: pick("description", guess.description) ?? Math.min(1, width - 1),
    amount: pick("amount", guess.amount) ?? Math.min(2, width - 1),
    balance: pick("balance", guess.balance),
    invert: search.invert !== undefined ? search.invert === "1" : guess.invert,
  };
  const preview = previewMapping(row, mapping);
  const firstRows = (mapping.header ? table.slice(1) : table).slice(0, 3);
  return {
    id: row.id,
    fileName: row.file_name,
    columns: Array.from({ length: width }, (_, i) => ({ index: i, label: `Coluna ${letter(i)}`, header: mapping.header ? (table[0]?.[i] ?? "") : "" })),
    rows: firstRows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? "")),
    mapping,
    preview: { count: preview.count, from: preview.from ? day.format(new Date(`${preview.from}T12:00:00Z`)) : null, to: preview.to ? day.format(new Date(`${preview.to}T12:00:00Z`)) : null },
  };
}

// ---------- /settings/import/[id]/review ----------

export async function importReview(params: Record<string, string>) {
  const { user, row } = await loadImport(params.id);
  if (row.status !== "draft") redirect(`/settings/import/${row.id}/done`);
  if (!row.account_id) redirect(`/settings/import/${row.id}`);
  if (row.format === "csv" && !row.mapping?.known) redirect(`/settings/import/${row.id}/columns`);
  const [review, household, choices] = await Promise.all([buildReview(user.id, row), getHousehold(user.id), accountChoices(user.id, row)]);
  const account = choices.accounts.find((a) => a.id === row.account_id);
  const toImport = review.counts.new + review.counts.review;
  return {
    id: row.id,
    accountName: account ? `${account.name}${account.card_last4 && !account.name.includes(account.card_last4) ? ` •• ${account.card_last4}` : ""}` : "Conta",
    period: monthOrPeriod(row.period_start, row.period_end),
    applyRules: row.apply_rules,
    partnerName: household?.partner?.name ?? null,
    counts: review.counts,
    toImport,
    totals: review.totals,
    hasBalance: row.statement_balance_cents !== null,
    tags: review.tags,
    items: review.items.map((i) => ({ ...i, dateLabel: day.format(new Date(`${i.date}T12:00:00Z`)) })),
  };
}

// ---------- /settings/import/[id]/done ----------

export async function importDone(params: Record<string, string>) {
  const { user, row } = await loadImport(params.id);
  if (row.status === "draft") redirect(`/settings/import/${row.id}/review`);
  const [household, choices] = await Promise.all([getHousehold(user.id), accountChoices(user.id, row)]);
  const account = choices.accounts.find((a) => a.id === row.account_id) ?? null;
  return {
    id: row.id,
    status: row.status,
    title: `${monthOrPeriod(row.period_start, row.period_end).replace(/^./, (c) => c.toUpperCase())} ${account?.institution ? `do ${account.institution}` : "da conta"} importado`,
    imported: row.imported_count,
    skipped: row.skipped_count,
    balanceCents: row.set_balance ? row.statement_balance_cents : null,
    oursCount: row.ours_count,
    oursCents: row.ours_cents,
    partnerName: household?.partner?.name ?? null,
    account: account ? { id: account.id, name: account.name, visibilityLabel: VISIBILITY_TEXT[account.visibility], reminder: account.statement_reminder } : null,
    month: row.period_end ? monthOf(row.period_end) : null,
    nextMonth: row.period_end ? formatMonthLong(monthOf(addMonths(`${monthOf(row.period_end)}-01`, 1))).split(" ")[0].toLowerCase() : null,
  };
}
