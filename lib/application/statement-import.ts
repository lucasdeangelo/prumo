import "server-only";

import { categorize, type Categorization } from "@/lib/domain/categorize";
import { addDays, daysBetween, formatMonthLong, monthOf, todayIn } from "@/lib/domain/dates";
import { normalizeMerchant } from "@/lib/domain/normalize";
import {
  applyCsvMapping,
  decodeStatement,
  detectFormat,
  finalBalance,
  guessCsvMapping,
  matchExisting,
  MAX_STATEMENT_BYTES,
  parseCsv,
  parseOfx,
  parsePdfLines,
  STALE_STATEMENT_DAYS,
  statementTotals,
  type CsvMapping,
  type ExistingFact,
  type ParsedStatement,
  type StatementEntry,
  type StatementFormat,
} from "@/lib/domain/statement";
import { applyPrivacyRules } from "@/lib/domain/visibility";
import { listRules, listTags } from "@/lib/repositories/reads";
import { createAdminClient } from "@/lib/supabase/admin";

import { autoReconcileBills } from "./bills";
import { listPrivacyRules } from "./privacy";
import { runSubscriptionDetection } from "./subscriptions";
import { DomainError } from "./transactions";

export type ImportRow = {
  id: string;
  user_id: string;
  account_id: string | null;
  status: "draft" | "imported" | "undone";
  format: StatementFormat;
  file_name: string;
  file_size: number;
  bank_name: string | null;
  bank_code: string | null;
  account_last4: string | null;
  period_start: string | null;
  period_end: string | null;
  statement_balance_cents: number | null;
  raw_table: string[][] | null;
  mapping: (CsvMapping & { known?: boolean }) | null;
  entries: StatementEntry[];
  apply_rules: boolean;
  imported_count: number;
  skipped_count: number;
  ours_count: number;
  ours_cents: number;
  set_balance: boolean;
  previous_balance_cents: number | null;
  previous_balance_synced_at: string | null;
  created_at: string;
  imported_at: string | null;
};

type AccountLite = {
  id: string;
  name: string;
  institution: string | null;
  card_last4: string | null;
  balance_cents: number | null;
  visibility: "private" | "totals" | "details";
  is_manual: boolean;
  pluggy_item_id: string | null;
  statement_mapping: { mapping: CsvMapping; columns: number } | null;
  statement_reminder: boolean;
};

const ACCOUNT_COLUMNS = "id, name, institution, card_last4, balance_cents, visibility, is_manual, pluggy_item_id, statement_mapping, statement_reminder";
const DRAFT_TTL_DAYS = 3;

/** external_reference of an imported line: per account, so the same file in two accounts is two facts. */
const lineRef = (accountId: string, ref: string) => `stmt:${accountId}:${ref}`;

// ---------- reading the file ----------

/** Text lines of a PDF: words on the same height form a line, left to right. */
async function pdfLines(bytes: Uint8Array): Promise<string[]> {
  const { extractTextItems, getDocumentProxy } = await import("unpdf");
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes);
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (/Password/i.test(name)) throw new DomainError("Esse PDF tem senha. Baixe o extrato sem senha (ou em OFX) e tente de novo.");
    throw new DomainError("Não conseguimos abrir esse PDF.");
  }
  const { items } = await extractTextItems(pdf);
  const lines: string[] = [];
  for (const page of items) {
    const rows: Array<{ y: number; parts: Array<{ x: number; text: string }> }> = [];
    for (const item of page) {
      if (!item.str.trim()) continue;
      const row = rows.find((r) => Math.abs(r.y - item.y) <= Math.max(2, item.height * 0.4));
      if (row) row.parts.push({ x: item.x, text: item.str });
      else rows.push({ y: item.y, parts: [{ x: item.x, text: item.str }] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) lines.push(row.parts.sort((a, b) => a.x - b.x).map((p) => p.text.trim()).join(" "));
  }
  return lines;
}

async function readStatement(name: string, bytes: Uint8Array): Promise<ParsedStatement> {
  const format = detectFormat(bytes, name);
  if (!format) throw new DomainError("Não reconhecemos esse arquivo. Mande o extrato em OFX, CSV ou PDF.");
  if (format === "pdf") {
    const lines = await pdfLines(bytes);
    if (lines.length === 0) throw new DomainError("Esse PDF não tem texto (parece uma imagem). Baixe o extrato em OFX ou CSV.");
    return parsePdfLines(lines, name, todayIn());
  }
  const text = decodeStatement(bytes);
  return format === "ofx" ? parseOfx(text) : parseCsv(text, name);
}

// ---------- drafts ----------

/** Reads the file and keeps what it says as a draft; the person continues on /settings/import/<id>. */
export async function createStatementDraft(userId: string, file: { name: string; bytes: Uint8Array }, accountId: string | null = null) {
  if (file.bytes.byteLength === 0) throw new DomainError("O arquivo está vazio.");
  if (file.bytes.byteLength > MAX_STATEMENT_BYTES) throw new DomainError("O arquivo passa de 10 MB.");
  const name = file.name.replace(/[\\/]/g, "_").slice(0, 200) || "extrato";
  const parsed = await readStatement(name, file.bytes);
  if (parsed.format !== "csv" && parsed.entries.length === 0) throw new DomainError("Não encontramos lançamentos nesse arquivo.");
  if (parsed.format === "csv" && (parsed.table?.length ?? 0) === 0) throw new DomainError("A planilha está vazia.");

  const admin = createAdminClient();
  // Drafts nobody finished are thrown away after a few days.
  await admin.from("statement_imports").delete().eq("user_id", userId).eq("status", "draft").lt("created_at", new Date(Date.now() - DRAFT_TTL_DAYS * 86_400_000).toISOString());
  const { data, error } = await admin
    .from("statement_imports")
    .insert({
      user_id: userId,
      format: parsed.format,
      file_name: name,
      file_size: file.bytes.byteLength,
      bank_name: parsed.bankName,
      bank_code: parsed.bankCode,
      account_last4: parsed.accountLast4,
      period_start: parsed.periodStart,
      period_end: parsed.periodEnd,
      statement_balance_cents: parsed.balanceCents,
      raw_table: parsed.format === "csv" ? parsed.table : null,
      mapping: parsed.mapping ? { ...parsed.mapping, known: parsed.knownLayout } : null,
      entries: parsed.entries,
      // Came from "Importar" on one account of the list: that account is the suggestion.
      account_id: accountId && (await userAccounts(userId)).some((a) => a.id === accountId) ? accountId : null,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Falha ao guardar o extrato: ${error.message}`);
  return data.id as string;
}

export async function getImport(userId: string, id: string): Promise<ImportRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from("statement_imports").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  return (data as ImportRow | null) ?? null;
}

async function requireDraft(userId: string, id: string) {
  const row = await getImport(userId, id);
  if (!row) throw new DomainError("Importação não encontrada.");
  if (row.status !== "draft") throw new DomainError("Essa importação já foi concluída.");
  return row;
}

async function userAccounts(userId: string): Promise<AccountLite[]> {
  const { data } = await createAdminClient().from("accounts").select(ACCOUNT_COLUMNS).eq("user_id", userId).is("archived_at", null).order("created_at");
  return (data ?? []) as AccountLite[];
}

/** Accounts the file can go into, the likeliest first: same final digits, then same bank. */
export async function accountChoices(userId: string, row: ImportRow) {
  const accounts = await userAccounts(userId);
  const { data: imports } = await createAdminClient().from("statement_imports").select("account_id").eq("user_id", userId).eq("status", "imported");
  const imported = new Set((imports ?? []).map((i) => i.account_id as string));
  const bank = row.bank_name?.toLowerCase() ?? null;
  const score = (a: AccountLite) =>
    (row.account_last4 && a.card_last4 === row.account_last4 ? 4 : 0) + (bank && a.institution?.toLowerCase() === bank ? 2 : 0) + (imported.has(a.id) ? 1 : 0) + (a.is_manual ? 0.5 : 0);
  const ranked = accounts.map((a) => ({ account: a, score: score(a), imported: imported.has(a.id) })).sort((x, y) => y.score - x.score);
  const best = ranked[0] && ranked[0].score >= 2 ? ranked[0].account.id : null;
  return { accounts: ranked.map((r) => ({ ...r.account, importedBefore: r.imported })), suggested: row.account_id ?? best };
}

/** Puts the draft in an account (or a new one); answers which step comes next. */
export async function chooseImportAccount(userId: string, id: string, choice: string): Promise<"columns" | "review"> {
  const row = await requireDraft(userId, id);
  const admin = createAdminClient();
  let account: AccountLite | null = null;
  if (choice === "new") {
    const bank = row.bank_name ?? "Conta";
    const { data, error } = await admin
      .from("accounts")
      .insert({ user_id: userId, name: `${bank} · conta`, type: "MANUAL", is_manual: true, institution: row.bank_name, card_last4: row.account_last4 })
      .select(ACCOUNT_COLUMNS)
      .single();
    if (error) throw new Error(`Falha ao criar conta: ${error.message}`);
    account = data as AccountLite;
  } else {
    account = (await userAccounts(userId)).find((a) => a.id === choice) ?? null;
    if (!account) throw new DomainError("Conta inválida.");
  }
  const update: Record<string, unknown> = { account_id: account.id };
  let next: "columns" | "review" = "review";
  if (row.format === "csv" && !row.mapping?.known) {
    // The columns this account's last CSV had ("o Prumo lembra nas próximas importações").
    const width = Math.max(...(row.raw_table ?? []).map((r) => r.length), 0);
    const saved = account.statement_mapping;
    if (saved && saved.columns === width) {
      const entries = applyCsvMapping(row.raw_table ?? [], saved.mapping);
      if (entries.length > 0) Object.assign(update, mappedFields(entries, saved.mapping, true));
      else next = "columns";
    } else next = "columns";
  }
  await admin.from("statement_imports").update(update).eq("user_id", userId).eq("id", id);
  return next;
}

function mappedFields(entries: StatementEntry[], mapping: CsvMapping, known: boolean) {
  const dates = entries.map((e) => e.date).sort();
  return { entries, mapping: { ...mapping, known }, period_start: dates[0] ?? null, period_end: dates[dates.length - 1] ?? null, statement_balance_cents: finalBalance(entries) };
}

/** Starting point of the columns screen: the mapping read from the file, else a fresh guess. */
export function guessForColumns(row: ImportRow): CsvMapping {
  const table = row.raw_table ?? [];
  const guess = row.mapping ?? guessCsvMapping(table).mapping;
  return guess
    ? { header: guess.header, date: guess.date, description: guess.description, amount: guess.amount, balance: guess.balance, invert: guess.invert }
    : { header: false, date: 0, description: 1, amount: 2, balance: null, invert: false };
}

/** Preview of a mapping on the columns screen: how many lines it reads and their period. */
export function previewMapping(row: ImportRow, mapping: CsvMapping) {
  const entries = applyCsvMapping(row.raw_table ?? [], mapping);
  const dates = entries.map((e) => e.date).sort();
  return { count: entries.length, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null };
}

export async function saveImportMapping(userId: string, id: string, mapping: CsvMapping) {
  const row = await requireDraft(userId, id);
  const table = row.raw_table ?? [];
  const width = Math.max(...table.map((r) => r.length), 0);
  const columns = [mapping.date, mapping.description, mapping.amount, ...(mapping.balance === null ? [] : [mapping.balance])];
  if (columns.some((c) => !Number.isInteger(c) || c < 0 || c >= width)) throw new DomainError("Escolha uma coluna para cada campo.");
  if (new Set(columns).size !== columns.length) throw new DomainError("Cada campo precisa de uma coluna diferente.");
  const entries = applyCsvMapping(table, mapping);
  if (entries.length === 0) throw new DomainError("Com essas colunas não lemos nenhum lançamento. Confira a data e o valor.");
  const admin = createAdminClient();
  await admin.from("statement_imports").update(mappedFields(entries, mapping, true)).eq("user_id", userId).eq("id", id);
  if (row.account_id) await admin.from("accounts").update({ statement_mapping: { mapping, columns: width } }).eq("user_id", userId).eq("id", row.account_id);
}

export async function setImportRules(userId: string, id: string, on: boolean) {
  await requireDraft(userId, id);
  await createAdminClient().from("statement_imports").update({ apply_rules: on }).eq("user_id", userId).eq("id", id);
}

// ---------- review ----------

export type ReviewItem = {
  index: number;
  date: string;
  description: string;
  amountCents: number;
  status: "new" | "review" | "existing";
  tagId: string | null;
  tagName: string | null;
  category: Categorization["source"] | null;
  uncertain: boolean;
  existing: { label: string; source: string } | null;
};

async function existingFacts(userId: string, accountId: string, from: string, to: string): Promise<ExistingFact[]> {
  const { data } = await createAdminClient()
    .from("transactions")
    .select("id, transaction_date, amount_cents, type, external_reference, source, user_description, merchant, provider_description, account_id")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .or(`account_id.eq.${accountId},account_id.is.null`)
    .gte("transaction_date", addDays(from, -3))
    .lte("transaction_date", addDays(to, 3))
    .limit(10000);
  return (data ?? [])
    // Facts without an account (typed on WhatsApp or by hand) may be this statement's lines;
    // imported or bank facts of other accounts never are.
    .filter((t) => t.account_id === accountId || t.source === "manual" || t.source === "whatsapp")
    .map((t) => ({
      id: t.id as string,
      date: t.transaction_date as string,
      amountCents: t.type === "credit" ? (t.amount_cents as number) : -(t.amount_cents as number),
      ref: (t.external_reference as string | null) ?? null,
      label: (t.user_description || t.merchant || t.provider_description || "Lançamento") as string,
      source: t.source as string,
    }));
}

export async function buildReview(userId: string, row: ImportRow) {
  if (!row.account_id) throw new DomainError("Escolha a conta antes.");
  const admin = createAdminClient();
  const [rules, tags] = await Promise.all([row.apply_rules ? listRules(admin, userId) : Promise.resolve([]), listTags(admin, userId)]);
  const entries = row.entries;
  const dates = entries.map((e) => e.date).sort();
  const facts = entries.length ? await existingFacts(userId, row.account_id, dates[0], dates[dates.length - 1]) : [];
  const matched = matchExisting(entries.map((e) => ({ ...e, ref: lineRef(row.account_id as string, e.ref) })), facts);
  const tagName = new Map(tags.map((t) => [t.id, t.name]));
  const items: ReviewItem[] = entries.map((e, index) => {
    const type = e.amountCents > 0 ? "credit" : "debit";
    const category = categorize({ description: e.description, type }, rules, tags);
    const existing = matched[index].existing;
    const review = Boolean(e.uncertain) || !category || category.source === "fallback";
    return {
      index,
      date: e.date,
      description: e.description,
      amountCents: e.amountCents,
      status: existing ? "existing" : review ? "review" : "new",
      tagId: category?.tagId ?? null,
      tagName: category ? (tagName.get(category.tagId) ?? null) : null,
      category: category?.source ?? null,
      uncertain: Boolean(e.uncertain),
      existing: existing ? { label: existing.label, source: existing.source } : null,
    };
  });
  return {
    items,
    totals: statementTotals(entries, row.statement_balance_cents),
    counts: {
      read: items.length,
      new: items.filter((i) => i.status === "new").length,
      existing: items.filter((i) => i.status === "existing").length,
      review: items.filter((i) => i.status === "review").length,
    },
    tags: tags.map((t) => ({ id: t.id, name: t.name })),
  };
}

// ---------- import, undo ----------

/**
 * Saves the lines that are not in the Prumo yet. `choices` holds what the person changed on the
 * review screen: a tag per line index, or "skip" to leave a line out.
 */
export async function confirmImport(userId: string, id: string, choices: Map<number, string>) {
  const row = await requireDraft(userId, id);
  if (!row.account_id) throw new DomainError("Escolha a conta antes.");
  const accountId = row.account_id;
  const review = await buildReview(userId, row);
  const validTags = new Set(review.tags.map((t) => t.id));
  const privacyRules = await listPrivacyRules(userId);
  const admin = createAdminClient();

  // Claim the draft first: a second tap (or a retry from the app) finds it already taken.
  const { data: claimed } = await admin
    .from("statement_imports")
    .update({ status: "imported", imported_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  if (!claimed?.length) throw new DomainError("Essa importação já foi concluída.");

  const rows = review.items
    .filter((item) => item.status !== "existing" && choices.get(item.index) !== "skip")
    .map((item) => {
      const chosen = choices.get(item.index);
      const tagId = chosen && validTags.has(chosen) ? chosen : item.tagId;
      const byPerson = Boolean(chosen && validTags.has(chosen) && chosen !== item.tagId);
      const entry = row.entries[item.index];
      const privacy = applyPrivacyRules({ tag_id: tagId, account_id: accountId, label: entry.description }, privacyRules).privacy;
      return {
        user_id: userId,
        account_id: accountId,
        amount_cents: Math.abs(entry.amountCents),
        type: entry.amountCents > 0 ? "credit" : "debit",
        provider_description: entry.description,
        normalized_merchant: normalizeMerchant(entry.description) || null,
        transaction_date: entry.date,
        tag_id: tagId,
        category_confidence: byPerson ? 1 : (item.category === "rule" ? 1 : item.category === "keyword" ? 0.8 : item.category ? 0.2 : null),
        category_source: byPerson ? "user" : item.category,
        source: "import",
        external_reference: lineRef(accountId, entry.ref),
        is_reviewed: item.status === "review" && chosen !== undefined,
        scope: "mine",
        privacy,
        import_id: id,
      };
    });

  let inserted = 0;
  try {
    // Lines removed by hand (or by an undo) keep no claim on their identity: they may come back.
    for (let i = 0; i < rows.length; i += 200) {
      const refs = rows.slice(i, i + 200).map((r) => r.external_reference);
      await admin.from("transactions").update({ external_reference: null }).eq("user_id", userId).eq("source", "import").in("external_reference", refs).not("deleted_at", "is", null);
    }
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const { error } = await admin.from("transactions").insert(chunk);
      if (!error) {
        inserted += chunk.length;
        continue;
      }
      if (error.code !== "23505") throw new Error(error.message);
      // A line imported meanwhile: insert one by one and skip what already exists.
      for (const one of chunk) {
        const { error: oneError } = await admin.from("transactions").insert(one);
        if (!oneError) inserted += 1;
        else if (oneError.code !== "23505") throw new Error(oneError.message);
      }
    }
  } catch (error) {
    await admin.from("transactions").update({ deleted_at: new Date().toISOString(), external_reference: null }).eq("user_id", userId).eq("import_id", id);
    await admin.from("statement_imports").update({ status: "draft", imported_at: null }).eq("user_id", userId).eq("id", id);
    throw new Error(`Falha ao importar: ${error instanceof Error ? error.message : error}`);
  }

  // The statement's final balance becomes the account balance, unless a newer statement set it.
  const { data: account } = await admin.from("accounts").select("balance_cents, balance_synced_at, pluggy_item_id").eq("user_id", userId).eq("id", accountId).single();
  const { data: newer } = await admin
    .from("statement_imports")
    .select("id")
    .eq("account_id", accountId)
    .eq("status", "imported")
    .neq("id", id)
    .gt("period_end", row.period_end ?? "0001-01-01")
    .limit(1);
  const setsBalance = row.statement_balance_cents !== null && !account?.pluggy_item_id && !newer?.length;
  if (setsBalance) {
    await admin.from("accounts").update({ balance_cents: row.statement_balance_cents, balance_synced_at: new Date().toISOString() }).eq("user_id", userId).eq("id", accountId);
  }
  await admin
    .from("statement_imports")
    .update({
      imported_count: inserted,
      skipped_count: review.items.length - inserted,
      set_balance: setsBalance,
      previous_balance_cents: setsBalance ? (account?.balance_cents ?? null) : null,
      previous_balance_synced_at: setsBalance ? (account?.balance_synced_at ?? null) : null,
      raw_table: null,
    })
    .eq("user_id", userId)
    .eq("id", id);

  await runSubscriptionDetection(userId).catch((error) => console.error("subscription detection failed", error instanceof Error ? error.message : error));
  await autoReconcileBills(userId).catch((error) => console.error("bill reconciliation failed", error instanceof Error ? error.message : error));
  return { imported: inserted, balanceSet: setsBalance };
}

/** Takes the lines of an import out (soft delete) and puts the account balance back when it can. */
export async function undoImport(userId: string, id: string) {
  const row = await getImport(userId, id);
  if (!row || row.status !== "imported") throw new DomainError("Importação não encontrada.");
  const admin = createAdminClient();
  const { data: txs } = await admin.from("transactions").select("id").eq("user_id", userId).eq("import_id", id).is("deleted_at", null);
  const ids = (txs ?? []).map((t) => t.id as string);
  // A line that paid a bill stays: removing it would reopen the bill without the person knowing.
  const { data: linked } = ids.length
    ? await admin.from("upcoming_bills").select("matched_transaction_id").eq("user_id", userId).in("matched_transaction_id", ids).is("deleted_at", null)
    : { data: [] };
  const keep = new Set((linked ?? []).map((b) => b.matched_transaction_id as string));
  const remove = ids.filter((t) => !keep.has(t));
  for (let i = 0; i < remove.length; i += 200) {
    // The line's identity is released too, so the same file can be imported again later.
    await admin.from("transactions").update({ deleted_at: new Date().toISOString(), external_reference: null }).eq("user_id", userId).in("id", remove.slice(i, i + 200));
  }
  if (row.account_id && row.set_balance) {
    const { data: account } = await admin.from("accounts").select("balance_cents").eq("user_id", userId).eq("id", row.account_id as string).maybeSingle();
    if (account && account.balance_cents === row.statement_balance_cents) {
      await admin.from("accounts").update({ balance_cents: row.previous_balance_cents, balance_synced_at: row.previous_balance_synced_at }).eq("user_id", userId).eq("id", row.account_id as string);
    }
  }
  await admin.from("statement_imports").update({ status: "undone", undone_at: new Date().toISOString() }).eq("user_id", userId).eq("id", id);
  return { removed: remove.length, kept: keep.size };
}

export async function setStatementReminder(userId: string, accountId: string, on: boolean) {
  const { error } = await createAdminClient().from("accounts").update({ statement_reminder: on }).eq("user_id", userId).eq("id", accountId);
  if (error) throw new Error(`Falha ao salvar: ${error.message}`);
}

// ---------- list, reminders ----------

/** Accounts fed by statements, with their latest import. */
export async function listStatementAccounts(userId: string) {
  const admin = createAdminClient();
  const { data: imports } = await admin
    .from("statement_imports")
    .select("id, account_id, period_end, imported_at, imported_count")
    .eq("user_id", userId)
    .eq("status", "imported")
    // "Último extrato" is the newest period, even when an older month was sent afterwards.
    .order("period_end", { ascending: false, nullsFirst: false })
    .order("imported_at", { ascending: false });
  const latest = new Map<string, { id: string; periodEnd: string | null; importedAt: string; count: number }>();
  for (const i of imports ?? []) {
    if (!latest.has(i.account_id as string)) latest.set(i.account_id as string, { id: i.id as string, periodEnd: i.period_end as string | null, importedAt: i.imported_at as string, count: i.imported_count as number });
  }
  if (latest.size === 0) return [];
  const accounts = (await userAccounts(userId)).filter((a) => latest.has(a.id));
  const today = todayIn();
  return accounts.map((a) => {
    const last = latest.get(a.id)!;
    const since = last.periodEnd ? daysBetween(last.periodEnd, today) : null;
    return {
      id: a.id,
      name: a.name,
      institution: a.institution,
      last4: a.card_last4,
      balanceCents: a.balance_cents,
      visibility: a.visibility,
      reminder: a.statement_reminder,
      lastImportId: last.id,
      lastMonth: last.periodEnd ? formatMonthLong(monthOf(last.periodEnd)).split(" ")[0].toLowerCase() : null,
      importedAt: last.importedAt,
      daysSince: since,
      stale: since !== null && since > STALE_STATEMENT_DAYS,
    };
  });
}

/** On the 1st, a WhatsApp reminder per account the person asked to be reminded about. */
export async function pendingStatementReminders(userIds: string[], today: string) {
  if (!today.endsWith("-01") || userIds.length === 0) return [];
  const { data } = await createAdminClient().from("accounts").select("id, user_id, name").in("user_id", userIds).eq("statement_reminder", true).is("archived_at", null);
  const previous = formatMonthLong(monthOf(addDays(today, -1))).toLowerCase();
  return (data ?? []).map((a) => ({
    user_id: a.user_id as string,
    type: "statement_reminder",
    dedupe_key: `statement:${a.id}:${monthOf(today)}`,
    text: `📄 Mês novo: mande o extrato de ${previous} da conta *${a.name}* para o Prumo (Ajustes › Importar extratos).`,
  }));
}
