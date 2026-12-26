import { useLocalSearchParams } from "expo-router";

import { PageHeader } from "@/ui/kit";
import { groupItems, PlanScreen } from "@/ui/planning";
import { ItemForm } from "@/ui/planning-forms";

export default function NewPlanningItem() {
  const { grupo } = useLocalSearchParams<{ grupo?: string }>();
  return (
    <PlanScreen keyboard gap={24}>
      {({ planning, crew }) => (
        <>
          <PageHeader title="Novo item" subtitle={planning.name} back={`/plans/${planning.id}`} />
          <ItemForm planningId={planning.id} category={grupo?.slice(0, 40)} categories={groupItems(planning.items).map((g) => g.category)} crew={crew} />
        </>
      )}
    </PlanScreen>
  );
}
