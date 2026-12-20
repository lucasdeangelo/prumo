"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/session";
import {
  chooseImportAccount,
  confirmImport,
  createStatementDraft,
  saveImportMapping,
  setImportRules,
  setStatementReminder,
  undoImport,
} from "@/lib/application/statement-import";
import { DomainError } from "@/lib/application/transactions";
import { MAX_STATEMENT_BYTES } from "@/lib/domain/statement";

export type ImportState = { error?: string; ok?: string } | undefined;

const id = z.uuid();

function friendly(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  console.error("statement import failed", error instanceof Error ? error.message : error);
  return "Algo deu errado. Tente novamente.";
}

/** Rethrows Next's redirect so it navigates; turns anything else into a message. */
async function attempt(run: () => Promise<void>): Promise<ImportState> {
  try {
    await run();
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw error;
    return { error: friendly(error) };
  }
}

/** Web: the file field. App: the file as base64 (`content`) with its name. */
export async function uploadStatementAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const { user } = await requireUser();
  let draftId = "";
  const outcome = await attempt(async () => {
    const file = formData.get("file");
    let name = "";
    let bytes: Uint8Array;
    if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
      if (file.size > MAX_STATEMENT_BYTES) throw new DomainError("O arquivo passa de 10 MB.");
      name = file.name;
      bytes = new Uint8Array(await file.arrayBuffer());
    } else {
      const content = formData.get("content");
      if (typeof content !== "string" || !content) throw new DomainError("Escolha o arquivo do extrato.");
      if (content.length > Math.ceil(MAX_STATEMENT_BYTES / 3) * 4 + 4) throw new DomainError("O arquivo passa de 10 MB.");
      name = String(formData.get("fileName") ?? "extrato");
      bytes = new Uint8Array(Buffer.from(content, "base64"));
    }
    const account = id.safeParse(formData.get("account"));
    draftId = await createStatementDraft(user.id, { name, bytes }, account.success ? account.data : null);
  });
  if (outcome) return outcome;
  redirect(`/settings/import/${draftId}`);
}

export async function chooseImportAccountAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const { user } = await requireUser();
  const parsed = z.object({ id, account: z.union([z.literal("new"), z.uuid()], { error: "Escolha a conta." }) }).safeParse({ id: formData.get("id"), account: formData.get("account") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Escolha a conta." };
  let next: "columns" | "review" = "review";
  const outcome = await attempt(async () => {
    next = await chooseImportAccount(user.id, parsed.data.id, parsed.data.account);
  });
  if (outcome) return outcome;
  redirect(`/settings/import/${parsed.data.id}/${next}`);
}

const column = z.coerce.number().int().min(0).max(200);

export async function saveImportMappingAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const { user } = await requireUser();
  const parsed = z
    .object({
      id,
      date: column,
      description: column,
      amount: column,
      balance: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), column.nullable()),
      header: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
      invert: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
    })
    .safeParse(Object.fromEntries(["id", "date", "description", "amount", "balance", "header", "invert"].map((k) => [k, formData.get(k)])));
  if (!parsed.success) return { error: "Escolha uma coluna para data, descrição e valor." };
  const { id: draft, ...mapping } = parsed.data;
  const outcome = await attempt(() => saveImportMapping(user.id, draft, mapping));
  if (outcome) return outcome;
  redirect(`/settings/import/${draft}/review`);
}

export async function importRulesAction(formData: FormData) {
  const { user } = await requireUser();
  const draft = id.parse(formData.get("id"));
  await setImportRules(user.id, draft, formData.get("on") === "true");
  revalidatePath(`/settings/import/${draft}/review`);
}

/** Fields `tag_<index>` hold the tag chosen on the review screen ("skip" leaves the line out). */
export async function confirmImportAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const { user } = await requireUser();
  const draft = id.safeParse(formData.get("id"));
  if (!draft.success) return { error: "Importação não encontrada." };
  const choices = new Map<number, string>();
  for (const [key, value] of formData.entries()) {
    const match = /^tag_(\d+)$/.exec(key);
    if (match && typeof value === "string" && value) choices.set(Number(match[1]), value);
  }
  const outcome = await attempt(async () => {
    await confirmImport(user.id, draft.data, choices);
  });
  if (outcome) return outcome;
  revalidatePath("/", "layout");
  redirect(`/settings/import/${draft.data}/done`);
}

export async function undoImportAction(formData: FormData) {
  const { user } = await requireUser();
  await undoImport(user.id, id.parse(formData.get("id")));
  revalidatePath("/", "layout");
  redirect("/settings/import");
}

export async function statementReminderAction(formData: FormData) {
  const { user } = await requireUser();
  await setStatementReminder(user.id, id.parse(formData.get("account")), formData.get("on") === "true");
  revalidatePath("/settings/import");
}
