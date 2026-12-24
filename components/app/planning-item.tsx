// Pieces of the item screen: photo grid, amounts and the payments tied to the bank.
import Link from "next/link";

import { chooseQuoteAction, deleteQuoteAction, linkPaymentAction, unlinkPaymentAction } from "@/app/(app)/plans/actions";
import { SectionHeader } from "@/components/app/bits";
import { ChevronRightIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { AddRow } from "@/components/app/planning-attach";
import { cardBox, Cost, listBox, Photo } from "@/components/app/planning-bits";
import { ActionForm } from "@/components/app/planning-form";
import { QuoteForm } from "@/components/app/planning-forms";
import { TapForm, TapOption, TapRemove, TapWhen } from "@/components/app/tap";
import { buttonVariants } from "@/components/ui/button";
import type { PlanningDebit, PlanningFile, PlanningFull, PlanningItem, PlanningPayment } from "@/lib/application/planning";
import { formatDayShort } from "@/lib/domain/dates";
import { itemCost } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

/** One big photo and two small ones; the last one says how many more there are. */
export function PhotoGrid({ photos }: { photos: PlanningFile[] }) {
  if (photos.length === 0) return null;
  const [first, second, third] = photos;
  const more = photos.length - 3;
  return (
    <div className={cn("grid gap-2", second && "grid-cols-[2fr_1fr]")}>
      <Photo file={first} className="h-[150px] rounded-[14px]" />
      {second ? (
        <div className={cn("grid gap-2", third && "grid-rows-2")}>
          <Photo file={second} className={cn("rounded-[12px]", third ? "h-[71px]" : "h-[150px]")} />
          {third && more <= 0 ? <Photo file={third} className="h-[71px] rounded-[12px]" /> : null}
          {third && more > 0 ? <a href="#arquivos" className="flex h-[71px] items-center justify-center rounded-[12px] bg-muted text-[12px] text-foreground no-underline hover:text-foreground">+ {more + 1} fotos</a> : null}
        </div>
      ) : null}
    </div>
  );
}

const line = "flex min-h-11 items-center justify-between gap-3 py-2 text-[14px]";

/** Total, unit price and the instalments, each one opening its own screen. */
export function AmountCard({ planning, item }: { planning: PlanningFull; item: PlanningItem }) {
  const cost = itemCost(item);
  return (
    <section aria-label="Valores" className={cn(cardBox, "divide-y divide-border py-1.5")}>
      <div className={line}><span className="text-muted-foreground">Total</span><Cost cents={cost.cents} estimated={cost.estimated} /></div>
      {item.unit_cents ? (
        <div className={line}><span className="text-muted-foreground">{item.unit_label ?? "Valor unitário"}</span><span className="tabular"><Money cents={item.unit_cents} /> × {item.unit_count ?? 1}</span></div>
      ) : null}
      {item.payments.map((p) => (
        <Link key={p.id} href={`/plans/${planning.id}/items/${item.id}/payments/${p.id}`} className={cn(line, "text-foreground no-underline hover:text-foreground")}>
          <span className="text-muted-foreground">{p.label}{p.paid_on ? ` pago em ${formatDayShort(p.paid_on)}` : p.due_on ? ` · ${formatDayShort(p.due_on)}` : ""}</span>
          <span className={cn("tabular flex items-center gap-1", p.paid_on && "font-medium text-success")}><Money cents={p.amount_cents} /><ChevronRightIcon className="size-4 text-muted-foreground" /></span>
        </Link>
      ))}
    </section>
  );
}

export function QuotesSection({ item }: { item: PlanningItem }) {
  return (
    <section className="grid gap-2">
      <SectionHeader title="Orçamentos" />
      {item.quotes.length > 0 ? (
        <ul className={listBox}>
          {item.quotes.map((q) => (
            <li key={q.id} className="flex items-center gap-2 py-1.5 pl-4 pr-1">
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{q.supplier}</span><span className="tabular block text-[13px] text-muted-foreground"><Money cents={q.amount_cents} /></span></span>
              <TapForm action={chooseQuoteAction} fields={{ item: item.id }}>
                <TapOption name="quote" value={q.id} clears current={q.chosen ? q.id : ""} className="min-h-11 rounded-full border px-3.5 text-[13px] font-medium" on="border-foreground bg-foreground text-background" off="border-border hover:border-foreground">
                  <TapWhen name="quote" value={q.id} current={q.chosen ? q.id : ""} then="Escolhido" otherwise="Escolher" />
                </TapOption>
              </TapForm>
              <TapRemove action={deleteQuoteAction} id={q.id} label={`Apagar o orçamento de ${q.supplier}`} />
            </li>
          ))}
        </ul>
      ) : null}
      <AddRow label="Adicionar orçamento"><QuoteForm itemId={item.id} /></AddRow>
    </section>
  );
}

/** Debits already tied to an instalment, plus the ones that look like the next to tie. */
export function LinkedSection({ planning, item, suggestions }: { planning: PlanningFull; item: PlanningItem; suggestions: Array<{ payment: PlanningPayment; debit: PlanningDebit }> }) {
  if (item.payments.length === 0) return null;
  const linked = item.payments.filter((p) => p.transaction_id);
  const next = item.payments.find((p) => !p.paid_on);
  return (
    <section className="grid gap-2">
      <SectionHeader title="Ligado às movimentações" />
      {suggestions.map(({ payment, debit }) => (
        <div key={payment.id} className="grid gap-3 rounded-2xl border border-primary bg-[#f2f6f4] p-4">
          <p className="text-[14px]">
            Este débito parece pagar “{payment.label}”:{" "}
            <b className="font-medium">{debit.merchant ?? "Sem descrição"}</b>, {formatDayShort(debit.transaction_date)}, <Money cents={debit.amount_cents} />.
          </p>
          <ActionForm action={linkPaymentAction} hidden={{ planning: planning.id, item: item.id, payment: payment.id, transaction: debit.id }}>
            <button type="submit" className={buttonVariants({ variant: "secondary" })}>Ligar ao item</button>
          </ActionForm>
        </div>
      ))}
      {linked.length > 0 ? (
        <ul className={listBox}>
          {linked.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2 pl-4 pr-1">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{p.merchant ?? p.label}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{[formatDayShort(p.paid_on!), p.account_label, p.label].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular text-[13px] font-medium">− <Money cents={p.amount_cents} /></span>
              <TapRemove action={unlinkPaymentAction} id={p.id} label={`Desligar o débito de ${p.label}`} />
            </li>
          ))}
        </ul>
      ) : null}
      {suggestions.length === 0 ? (
        <p className="px-1 text-[12px] text-muted-foreground">
          {next ? `Quando “${next.label}” cair no banco, o Prumo sugere ligar a este item.` : linked.length === 0 ? "Abra uma parcela para ligar o débito que a pagou." : "Todas as parcelas estão pagas."}
        </p>
      ) : null}
    </section>
  );
}
