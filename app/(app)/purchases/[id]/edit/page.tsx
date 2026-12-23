import { notFound } from "next/navigation";

import { PageHeader } from "@/components/app/bits";
import { PlanForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { getPlan, purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Editar plano · Prumo" };

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { plan, savings } = await getPlan(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  return (
    <div className="grid gap-4">
      <PageHeader title="Editar plano" subtitle={plan.name} back={`/purchases/${plan.id}`} />
      <PlanForm
        defaultSpace={plan.space}
        today={todayIn()}
        savedCents={savings.reduce((s, x) => s + x.amount_cents, 0)}
        defaults={{
          id: plan.id,
          kind: plan.kind,
          name: plan.name,
          mode: plan.mode,
          category: plan.category,
          budgetCents: plan.budget_cents,
          monthlySavingCents: plan.monthly_saving_cents,
          dayOfMonth: plan.day_of_month,
          weekday: plan.weekday,
          requirements: plan.requirements,
          alertBelowCents: plan.alert_below_cents,
        }}
      />
    </div>
  );
}
