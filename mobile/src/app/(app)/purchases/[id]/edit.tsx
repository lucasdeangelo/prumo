import type { PlanKind } from "@domain/purchases";
import { useLocalSearchParams } from "expo-router";

import { Card, PageHeader } from "@/ui/kit";
import { PlanForm } from "@/ui/purchase-forms";
import { Screen } from "@/ui/screen";

type Data = {
  today: string;
  savedCents: number;
  plan: { id: string; space: "meu" | "nosso"; kind: PlanKind; name: string; mode: "product" | "type"; category: string | null; budgetCents: number | null; monthlySavingCents: number | null; dayOfMonth: number | null; weekday: number | null; requirements: string[]; alertBelowCents: number | null };
};

export default function EditPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen<Data> path={`purchases/${id}/edit`} keyboard gap={0} fallbackBack="/purchases">
      {(d) => (
        <>
          <PageHeader title="Editar plano" subtitle={d.plan.name} back={`/purchases/${d.plan.id}`} />
          <Card><PlanForm key={d.plan.id} defaultSpace={d.plan.space} today={d.today} savedCents={d.savedCents} defaults={d.plan} /></Card>
        </>
      )}
    </Screen>
  );
}
