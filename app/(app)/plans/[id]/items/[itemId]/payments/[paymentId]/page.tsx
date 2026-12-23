import { notFound } from "next/navigation";

import { deletePaymentAction, unlinkPaymentAction, unpayPaymentAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { Money } from "@/components/app/money";
import { cardBox } from "@/components/app/planning-bits";
import { ConfirmDelete } from "@/components/app/planning-form";
import { LinkDebitForm, PayForm } from "@/components/app/planning-forms";
import { buttonVariants } from "@/components/ui/button";
import { debitMatches } from "@/lib/application/planning";
import { formatDayLabel, formatDayShort } from "@/lib/domain/dates";

export const metadata = { title: "Parcela · Prumo" };

export default async function PlanningPaymentPage({ params }: { params: Promise<{ id: string; itemId: string; paymentId: string }> }) {
  const { id, itemId, paymentId } = await params;
  const { user, ctx, planning, crew, today } = await openPlanning(id);
  const item = planning.items.find((i) => i.id === itemId);
  const payment = item?.payments.find((p) => p.id === paymentId);
  if (!item || !payment) notFound();
  const debits = (await debitMatches(ctx, [payment], item.title, 6)).get(payment.id) ?? [];
  const payer = crew.find((c) => c.userId === payment.paid_by)?.person;
  const status = payment.paid_on
    ? `Pago em ${formatDayLabel(payment.paid_on)}${payer && crew.length > 1 ? ` por ${payer.name}` : ""}`
    : payment.due_on ? `Vence ${formatDayLabel(payment.due_on)}` : "Sem data marcada";

  return (
    <div className="grid gap-6">
      <PageHeader title={payment.label} subtitle={item.title} back={`/plans/${planning.id}/items/${item.id}`} />
      <section className={cardBox}>
        <p className="tabular text-[26px] font-medium tracking-[-0.02em]"><Money cents={payment.amount_cents} /></p>
        <p className="text-[13px] text-muted-foreground">{status}</p>
        {payment.transaction_id ? (
          <p className="mt-2 text-[13px]">Ligado a “{payment.merchant ?? "débito"}”{payment.account_label ? `, ${payment.account_label}` : ""}, {formatDayShort(payment.paid_on!)}.</p>
        ) : null}
      </section>

      {payment.transaction_id ? (
        <form action={unlinkPaymentAction}>
          <input type="hidden" name="id" value={payment.id} />
          <button type="submit" className={buttonVariants({ variant: "outline", className: "w-full" })}>Desligar do débito</button>
        </form>
      ) : (
        <>
          {payment.paid_on ? (
            <form action={unpayPaymentAction}>
              <input type="hidden" name="id" value={payment.id} />
              <button type="submit" className={buttonVariants({ variant: "outline", className: "w-full" })}>Voltar para “a pagar”</button>
            </form>
          ) : (
            <section className="grid gap-3">
              <h2 className="text-base font-semibold">Marcar como paga</h2>
              <PayForm paymentId={payment.id} today={today} me={user.id} crew={crew.map((c) => ({ id: c.userId, name: c.person.name }))} />
            </section>
          )}
          <section className="grid gap-3 border-t border-border pt-5">
            <h2 className="text-base font-semibold">Ligar a uma movimentação</h2>
            {debits.length > 0 ? (
              <LinkDebitForm planningId={planning.id} itemId={item.id} paymentId={payment.id} debits={debits} />
            ) : (
              <p className="text-[14px] text-muted-foreground">Nenhum débito seu parecido com este por perto da data. Quando ele aparecer nas suas movimentações, volte aqui.</p>
            )}
          </section>
        </>
      )}
      <ConfirmDelete action={deletePaymentAction} hidden={{ id: payment.id, planning: planning.id, item: item.id }} label="Apagar parcela" question={`Apagar “${payment.label}”? Se já foi paga, ela sai do que está pago.`} className="border-t border-border pt-3" />
    </div>
  );
}
