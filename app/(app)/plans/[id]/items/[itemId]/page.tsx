import Link from "next/link";
import { notFound } from "next/navigation";

import { toggleItemAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { SectionHeader } from "@/components/app/bits";
import { NoteIcon } from "@/components/app/icons";
import { KIND_TINT } from "@/components/app/planning-art";
import { AddRow, FilesSection, LinksSection } from "@/components/app/planning-attach";
import { AddressBox, cardBox, Responsible } from "@/components/app/planning-bits";
import { TagHeader } from "@/components/app/planning-detail";
import { PaymentForm } from "@/components/app/planning-forms";
import { AmountCard, LinkedSection, PhotoGrid, QuotesSection } from "@/components/app/planning-item";
import { buttonVariants } from "@/components/ui/button";
import { debitMatches, strongMatch } from "@/lib/application/planning";
import { formatDayShort } from "@/lib/domain/dates";
import { instalmentStatus, itemCost } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

export const metadata = { title: "Item · Prumo" };

const pill = "inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium";
const paidPill = "bg-[#e4f0e9] text-[#1f5a3d]";

export default async function PlanningItemPage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  const { ctx, planning, crew, today } = await openPlanning(id);
  const item = planning.items.find((i) => i.id === itemId);
  if (!item) notFound();

  const matches = await debitMatches(ctx, item.payments, item.title);
  const suggestions = item.payments.flatMap((payment) => {
    const debit = matches.get(payment.id)?.[0];
    return debit && strongMatch(payment, debit) ? [{ payment, debit }] : [];
  });
  const files = planning.files.filter((f) => f.item_id === item.id);
  const status = instalmentStatus(item.payments);
  const next = item.payments.find((p) => !p.paid_on);
  const base = `/plans/${planning.id}`;
  const done = Boolean(item.done_at);
  const carer = crew.find((c) => c.userId === item.responsible_id)?.person;
  const cents = itemCost(item).cents;
  // What the instalments still do not cover, so the form opens with the right amount.
  const left = cents === null ? null : Math.max(0, cents - item.payments.reduce((sum, p) => sum + p.amount_cents, 0)) || null;

  return (
    <div className="grid gap-5">
      <TagHeader back={base} tag={<span className={cn("inline-block max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-medium", KIND_TINT[planning.kind])}>Checklist · {item.category}</span>} />
      <PhotoGrid photos={files.filter((f) => f.kind === "photo")} />
      <div className="grid gap-2">
        <h1 className="text-[22px] font-medium leading-tight tracking-[-0.02em]">{item.title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          {done ? <span className={cn(pill, paidPill)}>Feito</span> : null}
          {status ? <span className={cn(pill, status.paid === status.total ? paidPill : "bg-warning-bg text-warning-fg")}>{status.label}</span> : null}
          {!done && item.due_on ? <span>até {formatDayShort(item.due_on)}</span> : null}
          {crew.length > 1 ? <span className="inline-flex items-center gap-1.5"><Responsible crew={crew} id={item.responsible_id} size={18} />{carer ? `${carer.name} cuida` : "os dois cuidam"}</span> : null}
        </div>
      </div>

      <AmountCard planning={planning} item={item} />
      <AddRow label="Adicionar parcela ou pagamento"><PaymentForm key={item.payments.length} itemId={item.id} amountCents={left} today={today} /></AddRow>

      {item.address ? <section className="grid gap-2"><SectionHeader title="Endereço" /><AddressBox address={item.address} note={item.address_note} /></section> : null}
      {item.payments.length === 0 || item.quotes.length > 0 ? <QuotesSection item={item} /> : null}
      <LinksSection links={planning.links.filter((l) => l.item_id === item.id)} itemId={item.id} />
      <div id="arquivos" className="scroll-mt-4"><FilesSection planningId={planning.id} files={files} itemId={item.id} /></div>
      {item.note ? (
        <section className={cn(cardBox, "grid gap-1.5 px-4 py-3.5")}>
          <h2 className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><NoteIcon className="size-4" strokeWidth={1.8} />Notas</h2>
          <p className="whitespace-pre-line text-[13px]">{item.note}</p>
        </section>
      ) : null}
      <LinkedSection planning={planning} item={item} suggestions={suggestions} />

      <div className="grid grid-cols-2 gap-2.5">
        <Link href={`${base}/items/${item.id}/edit`} className={buttonVariants({ variant: "outline", className: "no-underline" })}>Editar</Link>
        {next ? (
          <Link href={`${base}/items/${item.id}/payments/${next.id}`} className={buttonVariants({ className: "px-3 no-underline hover:text-primary-foreground" })}>Marcar parcela paga</Link>
        ) : (
          <form action={toggleItemAction}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="done" value={done ? "0" : "1"} />
            <button type="submit" className={buttonVariants({ variant: done ? "secondary" : "default", className: "w-full" })}>{done ? "Reabrir item" : "Marcar como feito"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
