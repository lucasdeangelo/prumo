import { notFound } from "next/navigation";

import { deleteItemAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { groupItems } from "@/components/app/planning-bits";
import { ConfirmDelete } from "@/components/app/planning-form";
import { ItemForm } from "@/components/app/planning-forms";

export const metadata = { title: "Editar item · Prumo" };

export default async function EditPlanningItemPage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  const { planning, crew } = await openPlanning(id);
  const item = planning.items.find((i) => i.id === itemId);
  if (!item) notFound();
  return (
    <div className="grid gap-6">
      <PageHeader title="Editar item" subtitle={planning.name} back={`/plans/${planning.id}/items/${item.id}`} />
      <ItemForm planningId={planning.id} item={item} categories={groupItems(planning.items).map((g) => g.category)} crew={crew.map((c) => ({ id: c.userId, name: c.person.name }))} />
      <ConfirmDelete action={deleteItemAction} hidden={{ id: item.id, planning: planning.id }} label="Apagar item" question={`Apagar “${item.title}” com as parcelas, os links e os arquivos?`} className="border-t border-border pt-3" />
    </div>
  );
}
