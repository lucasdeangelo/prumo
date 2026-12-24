"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { chooseImportAccountAction, confirmImportAction, saveImportMappingAction, uploadStatementAction, type ImportState } from "@/app/(app)/settings/import/actions";
import { Amount } from "@/components/app/bits";
import { InstitutionMark } from "@/components/app/couple";
import { PlusIcon } from "@/components/app/icons";
import { SaveForm, useSave } from "@/components/app/save-form";
import { FormMessage, Select, SubmitButton } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export const UploadIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </svg>
);

/** Back arrow and, during the flow, "Etapa N de 3" on the right. */
export function StepHeader({ back, step }: { back?: string; step?: 1 | 2 | 3 }) {
  return (
    <header className="flex min-h-11 items-center justify-between">
      {back ? (
        <Link href={back} aria-label="Voltar" className="-ml-3 flex size-11 items-center justify-center rounded-full text-foreground hover:bg-muted hover:text-foreground">
          <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </Link>
      ) : (
        <span />
      )}
      {step ? <span className="label-mono">Etapa {step} de 3</span> : null}
    </header>
  );
}

/** "Etapa 1 de 3": three bars, the done ones in green. */
export function Steps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="flex gap-1.5" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <span key={n} className={cn("h-1 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-border")} />
      ))}
    </div>
  );
}

export function FormatTag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-[6px] bg-muted px-1.5 py-0.5 font-mono text-[11px] text-[#4a4e48]">{children}</span>;
}

// ---------- step 1: the file ----------

export function UploadForm({ account }: { account?: string }) {
  const [state, action] = useSave<ImportState>(uploadStatementAction);
  const [name, setName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  function picked(files: FileList | null) {
    const file = files?.[0];
    if (!file || !input.current) return;
    if (files !== input.current.files) {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.current.files = transfer.files;
    }
    setName(file.name);
    form.current?.requestSubmit();
  }

  return (
    <SaveForm ref={form} state={state} action={action} className="grid gap-3">
      {account ? <input type="hidden" name="account" value={account} /> : null}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          picked(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-[1.5px] border-dashed bg-card px-4 py-6 text-center transition-colors",
          dragging ? "border-primary bg-[#f2f6f4]" : "border-[#b9c9c0] hover:border-primary",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
          <UploadIcon className="size-[22px]" />
        </span>
        <span className="text-sm font-medium">{name ? `Lendo ${name}…` : "Escolher arquivo"}</span>
        <span className="text-xs text-muted-foreground">
          ou arraste aqui · <FormatTag>OFX</FormatTag> <FormatTag>CSV</FormatTag> <FormatTag>PDF</FormatTag> até 10 MB
        </span>
        <input ref={input} type="file" name="file" accept=".ofx,.qfx,.csv,.txt,.pdf,application/pdf,text/csv" className="sr-only" onChange={(e) => picked(e.target.files)} />
      </label>
      <FormMessage state={state} />
      <noscript>
        <SubmitButton pendingText="Lendo…">Enviar</SubmitButton>
      </noscript>
    </SaveForm>
  );
}

// ---------- step 1: which account ----------

type AccountOption = { id: string; name: string; institution: string | null; last4: string | null; note: string | null };

export function AccountChoiceForm({ id, accounts, suggested, newAccountName, known }: { id: string; accounts: AccountOption[]; suggested: string; newAccountName: string; known: boolean }) {
  const [state, action] = useSave<ImportState>(chooseImportAccountAction);
  const [choice, setChoice] = useState(suggested);
  const [showAll, setShowAll] = useState(false);
  // The suggested account first; the rest behind "Outra conta".
  const visible = showAll ? accounts : accounts.filter((a) => a.id === suggested).slice(0, 1);
  return (
    <SaveForm state={state} action={action} className="grid gap-4">
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 px-1 text-sm font-medium">Entra em qual conta do Prumo?</legend>
        {visible.map((a) => (
          <Option key={a.id} checked={choice === a.id} onChange={() => setChoice(a.id)} value={a.id}>
            <InstitutionMark name={a.institution ?? a.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {a.name}
                {a.last4 && !a.name.includes(a.last4) ? ` •• ${a.last4}` : ""}
              </span>
              {a.note ? <span className="block text-xs text-muted-foreground">{a.note}</span> : null}
            </span>
          </Option>
        ))}
        <Option checked={choice === "new"} onChange={() => setChoice("new")} value="new">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-[#4a4e48]">
            <PlusIcon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Criar nova conta</span>
            <span className="block truncate text-xs text-muted-foreground">{newAccountName}</span>
          </span>
        </Option>
        {!showAll && accounts.length > visible.length ? (
          <button type="button" onClick={() => setShowAll(true)} className="min-h-11 text-sm font-medium text-primary">
            Outra conta do Prumo
          </button>
        ) : null}
      </fieldset>
      <FormMessage state={state} />
      <SubmitButton pendingText="Lendo…" className="w-full">
        {known ? "Ler lançamentos" : "Indicar as colunas"}
      </SubmitButton>
    </SaveForm>
  );
}

function Option({ checked, onChange, value, children }: { checked: boolean; onChange: () => void; value: string; children: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-3.5 py-3 text-sm", checked ? "border-[1.5px] border-primary bg-[#f2f6f4]" : "border-border")}>
      <input type="radio" name="account" value={value} checked={checked} onChange={onChange} className="sr-only" />
      {children}
      <span aria-hidden="true" className={cn("size-5 shrink-0 rounded-full", checked ? "border-[6px] border-primary" : "border-[1.5px] border-[#c9ccc6]")} />
    </label>
  );
}

// ---------- step 1b: CSV columns ----------

type ColumnsProps = {
  id: string;
  columns: Array<{ index: number; label: string; header: string }>;
  mapping: { header: boolean; date: number; description: number; amount: number; balance: number | null; invert: boolean };
  preview: { count: number; from: string | null; to: string | null };
};

export function ColumnsForm({ id, columns, mapping, preview }: ColumnsProps) {
  const [state, action] = useSave<ImportState>(saveImportMappingAction);
  const router = useRouter();
  const options = columns.map((c) => ({ value: String(c.index), label: c.header ? `${c.label} · ${c.header}` : c.label }));
  // Changing a column asks the server how many lines it reads now.
  function update(key: string, value: string) {
    const next = new URLSearchParams({
      header: mapping.header ? "1" : "0",
      date: String(mapping.date),
      description: String(mapping.description),
      amount: String(mapping.amount),
      balance: mapping.balance === null ? "" : String(mapping.balance),
      invert: mapping.invert ? "1" : "0",
    });
    next.set(key, value);
    router.replace(`?${next.toString()}`, { scroll: false });
  }
  return (
    <SaveForm state={state} action={action} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="header" value={mapping.header ? "true" : "false"} />
      <ColumnSelect label="Data" hint="dia/mês/ano" name="date" value={mapping.date} options={options} onChange={(v) => update("date", v)} />
      <ColumnSelect label="Descrição" name="description" value={mapping.description} options={options} onChange={(v) => update("description", v)} />
      <ColumnSelect label="Valor" hint={mapping.invert ? "positivo é saída" : "negativo é saída"} name="amount" value={mapping.amount} options={options} onChange={(v) => update("amount", v)} />
      <ColumnSelect label="Saldo" optional name="balance" value={mapping.balance} options={[{ value: "", label: "Não tem" }, ...options]} onChange={(v) => update("balance", v)} />
      <label className="flex items-center gap-3 px-1 text-sm">
        <input type="checkbox" name="invert" checked={mapping.invert} onChange={(e) => update("invert", e.target.checked ? "1" : "0")} className="size-5 accent-[var(--primary)]" />
        Gastos aparecem como valor positivo (fatura de cartão)
      </label>
      <label className="flex items-center gap-3 px-1 text-sm">
        <input type="checkbox" checked={mapping.header} onChange={(e) => update("header", e.target.checked ? "1" : "0")} className="size-5 accent-[var(--primary)]" />A primeira linha é o título das
        colunas
      </label>
      {preview.count > 0 ? (
        <p className="flex items-start gap-2.5 rounded-xl bg-secondary px-4 py-3.5 text-[13px] leading-[19px] text-secondary-foreground">
          <CheckIcon />
          <span>
            Com isso, lemos {preview.count} {preview.count === 1 ? "lançamento" : "lançamentos"}
            {preview.from ? ` de ${preview.from} a ${preview.to}` : ""}.
          </span>
        </p>
      ) : (
        <p className="rounded-xl bg-warning-bg px-4 py-3.5 text-[13px] leading-[19px] text-warning-fg">Com essas colunas não lemos nenhum lançamento. Confira qual é a data e qual é o valor.</p>
      )}
      <FormMessage state={state} />
      <SubmitButton pendingText="Salvando…" className="w-full">
        Continuar
      </SubmitButton>
    </SaveForm>
  );
}

function ColumnSelect({
  label,
  hint,
  optional,
  name,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  name: string;
  value: number | null;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[13px] font-medium">
        {label} {optional ? <span className="font-normal text-muted-foreground">(opcional, ajuda a conferir)</span> : null}
        {hint ? <span className="font-normal text-muted-foreground"> · {hint}</span> : null}
      </span>
      <Select name={name} value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </label>
  );
}

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px size-[18px] shrink-0">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

// ---------- step 2: review ----------

type ReviewItem = {
  index: number;
  dateLabel: string;
  description: string;
  amountCents: number;
  status: "new" | "review" | "existing";
  tagId: string | null;
  tagName: string | null;
  category: string | null;
  uncertain: boolean;
  existing: { label: string; source: string } | null;
};

const SOURCE_TEXT: Record<string, string> = { whatsapp: "você lançou pelo WhatsApp", manual: "você lançou no app", import: "já veio de um extrato", pluggy: "veio do banco (Open Finance)" };
const CATEGORY_TEXT: Record<string, string> = { rule: "pela sua regra", keyword: "pelo nome", user: "escolhida por você" };

export function ReviewForm({
  id,
  items,
  tags,
  toImport,
  newCount,
  summary,
}: {
  id: string;
  items: ReviewItem[];
  tags: Array<{ id: string; name: string }>;
  toImport: number;
  newCount: number;
  summary: React.ReactNode;
}) {
  const [state, action] = useSave<ImportState>(confirmImportAction);
  const [filter, setFilter] = useState<"new" | "existing" | "review" | null>(null);
  const [showAllNew, setShowAllNew] = useState(false);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const skipped = Object.values(choices).filter((v) => v === "skip").length;
  const groups = useMemo(
    () => ({
      review: items.filter((i) => i.status === "review"),
      new: items.filter((i) => i.status === "new"),
      existing: items.filter((i) => i.status === "existing"),
    }),
    [items],
  );
  const reviewed = groups.review.filter((i) => choices[i.index] && choices[i.index] !== "skip").length;
  const shownNew = showAllNew ? groups.new : groups.new.slice(0, 4);
  const count = toImport - skipped;

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Counter n={groups.new.length} label="novos" active={filter === "new"} onClick={() => setFilter(filter === "new" ? null : "new")} />
        <Counter n={groups.existing.length} label="já no Prumo" active={filter === "existing"} onClick={() => setFilter(filter === "existing" ? null : "existing")} />
        <Counter n={groups.review.length} label="para revisar" warn active={filter === "review"} onClick={() => setFilter(filter === "review" ? null : "review")} />
      </div>
      {summary}
      <SaveForm state={state} action={action} className="grid gap-4">
        <input type="hidden" name="id" value={id} />
        {Object.entries(choices).map(([index, value]) => (
          <input key={index} type="hidden" name={`tag_${index}`} value={value} />
        ))}

        {groups.review.length > 0 && (!filter || filter === "review") ? (
          <Section title="Para revisar" aside={String(groups.review.length)}>
            {groups.review.map((item) => (
              <li key={item.index} className="grid gap-2 px-4 py-3">
                <Line item={item} pill={item.uncertain ? "Confira se é entrada ou saída" : "Confira a categoria"} />
                <div className="flex gap-2">
                  <Select
                    aria-label={`Tag de ${item.description}`}
                    value={choices[item.index] ?? item.tagId ?? ""}
                    onChange={(e) => setChoices((c) => ({ ...c, [item.index]: e.target.value }))}
                    className="min-h-10 flex-1 text-sm"
                  >
                    {item.tagId ? null : <option value="">Sem tag</option>}
                    {tags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                    <option value="skip">Não importar esta linha</option>
                  </Select>
                </div>
              </li>
            ))}
          </Section>
        ) : null}

        {groups.new.length > 0 && (!filter || filter === "new") ? (
          <Section title="Novos" aside={groups.new.length > shownNew.length ? `mostrando ${shownNew.length} de ${groups.new.length}` : String(groups.new.length)}>
            {shownNew.map((item) => (
              <li key={item.index} className="px-4 py-3">
                <Line item={item} />
              </li>
            ))}
            {groups.new.length > shownNew.length ? (
              <li>
                <button type="button" onClick={() => setShowAllNew(true)} className="min-h-12 w-full text-sm font-medium text-primary">
                  Ver todos os {groups.new.length}
                </button>
              </li>
            ) : null}
          </Section>
        ) : null}

        {groups.existing.length > 0 && (!filter || filter === "existing") ? (
          <Section title="Já estão no Prumo" aside={`${groups.existing.length} · ficam de fora`}>
            {groups.existing.map((item) => (
              <li key={item.index} className="px-4 py-3 opacity-60">
                <Line item={item} pill="Já está no Prumo · não entra" muted />
              </li>
            ))}
          </Section>
        ) : null}

        <FormMessage state={state} />
        <SubmitButton pendingText="Importando…" className="w-full" variant={count === 0 ? "secondary" : "default"}>
          {count === 0 ? "Nada novo para importar" : `Importar ${count} ${count === 1 ? "lançamento" : "lançamentos"}`}
        </SubmitButton>
        <p className="-mt-2 text-center text-xs text-muted-foreground">
          {newCount} {newCount === 1 ? "novo" : "novos"}
          {groups.review.length ? ` + ${groups.review.length - skipped} para revisar${reviewed ? ` (${reviewed} revisados)` : ""}` : ""}. Dá para desfazer a importação depois.
        </p>
      </SaveForm>
    </>
  );
}

function Counter({ n, label, active, warn, onClick }: { n: number; label: string; active: boolean; warn?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("grid gap-0.5 rounded-2xl border p-3 text-left", warn ? "border-[#ebddb8] bg-[#fbf6ea]" : "bg-card", active ? "border-[1.5px] border-primary" : warn ? "" : "border-border")}
    >
      <span className={cn("tabular text-[22px] font-medium", warn && "text-warning-fg")}>{n}</span>
      <span className={cn("text-xs", warn ? "text-warning-fg" : "text-muted-foreground")}>{label}</span>
    </button>
  );
}

function Section({ title, aside, children }: { title: string; aside: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground">{aside}</span>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">{children}</ul>
    </section>
  );
}

function Line({ item, pill, muted }: { item: ReviewItem; pill?: string; muted?: boolean }) {
  const detail = item.existing
    ? (SOURCE_TEXT[item.existing.source] ?? "já registrado")
    : item.tagName
      ? `${item.tagName}${item.category && CATEGORY_TEXT[item.category] ? ` · ${CATEGORY_TEXT[item.category]}` : ""}`
      : "sem categoria";
  return (
    <div className="flex items-center gap-3">
      <span className="grid min-w-0 flex-1 gap-[3px]">
        <span className="truncate text-[13px] font-medium">{item.description}</span>
        <span className="text-xs text-muted-foreground">
          {item.dateLabel} · {detail}
        </span>
        {pill ? (
          <span className="flex flex-wrap gap-1.5">
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", muted ? "bg-muted text-[#4a4e48]" : "bg-warning-bg text-warning-fg")}>{pill}</span>
          </span>
        ) : null}
      </span>
      <Amount cents={Math.abs(item.amountCents)} type={item.amountCents > 0 ? "credit" : "debit"} className="text-[13px]" />
    </div>
  );
}
