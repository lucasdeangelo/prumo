import Link from "next/link";

import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { ArrangeChecklist } from "@/components/app/checklist-arrange";
import { emptyBox, GroupedItems } from "@/components/app/planning-bits";
import { GroupChips } from "@/components/app/planning-detail";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Checklist · Prumo" };

export default async function PlanningChecklistPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ grupo?: string }> }) {
  const [{ id }, { grupo }] = await Promise.all([params, searchParams]);
  const { planning, crew } = await openPlanning(id);
  const group = planning.items.some((i) => i.category === grupo) ? grupo! : null;
  const items = planning.items.filter((i) => !group || i.category === group);
  const base = `/plans/${planning.id}`;
  const done = planning.items.filter((i) => i.done_at).length;
  return (
    <div className="grid gap-5">
      <PageHeader title="Checklist" subtitle={`${planning.name} · ${done} de ${planning.items.length} prontos`} back={base} />
      <GroupChips planning={planning} active={group} base={`${base}/checklist`} />
      {items.length > 0 ? <ArrangeChecklist planningId={planning.id}><GroupedItems planning={planning} items={items} crew={crew} /></ArrangeChecklist> : <p className={emptyBox}>Nada no checklist ainda.</p>}
      <Link href={`${base}/items/new${group ? `?grupo=${encodeURIComponent(group)}` : ""}`} className={buttonVariants({ className: "no-underline hover:text-primary-foreground" })}>Adicionar item</Link>
    </div>
  );
}
