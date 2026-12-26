import { useLocalSearchParams } from "expo-router";

import { EmptyState, PageHeader } from "@/ui/kit";
import { groupItems, PlanScreen } from "@/ui/planning";
import { ConfirmDelete, ItemForm } from "@/ui/planning-forms";

export default function EditPlanningItem() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return (
    <PlanScreen keyboard gap={24}>
      {({ planning, crew }) => {
        const base = `/plans/${planning.id}`;
        const item = planning.items.find((i) => i.id === itemId);
        if (!item) return <><PageHeader back={base} /><EmptyState title="Não encontrado">Esse item não existe mais.</EmptyState></>;
        return (
          <>
            <PageHeader title="Editar item" subtitle={planning.name} back={`${base}/items/${item.id}`} />
            <ItemForm planningId={planning.id} item={item} categories={groupItems(planning.items).map((g) => g.category)} crew={crew} />
            <ConfirmDelete action="deletePlanItem" fields={{ id: item.id, planning: planning.id }} to={base} label="Apagar item" question={`Apagar “${item.title}” com as parcelas, os links e os arquivos?`} />
          </>
        );
      }}
    </PlanScreen>
  );
}
