import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { groupItems } from "@/components/app/planning-bits";
import { ItemForm } from "@/components/app/planning-forms";

export const metadata = { title: "Novo item · Prumo" };

export default async function NewPlanningItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ grupo?: string }> }) {
  const [{ id }, { grupo }] = await Promise.all([params, searchParams]);
  const { planning, crew } = await openPlanning(id);
  return (
    <div className="grid gap-6">
      <PageHeader title="Novo item" subtitle={planning.name} back={`/plans/${planning.id}`} />
      <ItemForm planningId={planning.id} category={grupo?.slice(0, 40)} categories={groupItems(planning.items).map((g) => g.category)} crew={crew.map((c) => ({ id: c.userId, name: c.person.name }))} />
    </div>
  );
}
