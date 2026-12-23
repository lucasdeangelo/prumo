import { PageHeader } from "@/components/app/bits";
import { ReserveForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { loadPurchasesHome, purchaseCtx } from "@/lib/application/purchases";
import { todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Reserva para imprevistos · Prumo" };

export default async function ReservePage() {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { reserve } = await loadPurchasesHome(ctx, todayIn());
  return (
    <div className="grid gap-4">
      <PageHeader title="Reserva para imprevistos" subtitle={ctx.space === "nosso" ? "Nosso" : "Meu"} back="/purchases?tipo=unforeseen" />
      <p className="text-sm text-muted-foreground">O dinheiro separado para o que não dá para prever: um chuveiro que queima, um pneu, um remédio. Os imprevistos saem daqui.</p>
      <ReserveForm balanceCents={reserve?.balance_cents ?? 0} targetCents={reserve?.target_cents ?? null} monthlyCents={reserve?.monthly_cents ?? null} />
    </div>
  );
}
