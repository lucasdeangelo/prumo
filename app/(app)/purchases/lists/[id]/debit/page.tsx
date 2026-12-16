import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/app/bits";
import { LinkDebitForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { debitCandidates, getList, otherOpenLists, purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { formatDayShort, todayIn } from "@/lib/domain/dates";
import { listTotals } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Ligar débito à lista · Prumo" };

export default async function LinkDebitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { list, items, plan } = await getList(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  if (list.status === "done") redirect(`/purchases/lists/${list.id}`);
  const totals = listTotals(items);
  const today = todayIn();
  const [debits, others] = await Promise.all([
    debitCandidates(ctx, { date: today, cents: totals.doneCents || totals.estimateCents, merchantHint: null }),
    otherOpenLists(ctx, list),
  ]);
  const leftovers = items.filter((i) => i.status === "todo").map((i) => ({ id: i.id, name: i.name, estimateCents: i.estimate_cents }));

  return (
    <div className="grid gap-4">
      <PageHeader title="Ligar débito à lista" subtitle={list.name} back={`/purchases/lists/${list.id}`} />
      {debits.length ? (
        <>
          <p className="text-sm text-muted-foreground">
            Achamos compras no banco parecidas com esta lista{plan ? <> do plano <span className="font-medium text-foreground">{plan.name}</span></> : null}. Mostramos só os seus débitos.
          </p>
          <LinkDebitForm
            listId={list.id}
            debits={debits.map((d) => ({ ...d, dateLabel: formatDayShort(d.transaction_date) }))}
            estimateCents={totals.doneCents || totals.estimateCents}
            leftovers={leftovers}
            targets={others.map((l) => ({ id: l.id, name: l.name }))}
          />
        </>
      ) : (
        <div className="grid gap-3">
          <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-[14px] text-muted-foreground">
            Ainda não achamos o débito desta compra nas suas contas. Ele aparece aqui depois que o banco atualizar; se pagou com outro cartão, peça para quem pagou ligar pelo app.
          </p>
          <Link href={`/purchases/lists/${list.id}`} className="flex min-h-12 items-center justify-center rounded-[10px] border border-border bg-card text-[15px] font-medium text-foreground no-underline hover:text-foreground">Voltar para a lista</Link>
        </div>
      )}
    </div>
  );
}
