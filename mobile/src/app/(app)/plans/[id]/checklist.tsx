import { useState } from "react";

import { ArrangeArea } from "@/ui/arrange";
import { Button, PageHeader } from "@/ui/kit";
import { EmptyBox, PlanScreen, type PlanData } from "@/ui/planning";
import { GroupChips, GroupedItems, newItem } from "@/ui/planning-rows";

export default function PlanningChecklist() {
  return <PlanScreen>{(d) => <Checklist d={d} />}</PlanScreen>;
}

function Checklist({ d: { planning, crew } }: { d: PlanData }) {
  const [picked, setPicked] = useState<string | null>(null);
  const group = planning.items.some((i) => i.category === picked) ? picked : null;
  const items = planning.items.filter((i) => !group || i.category === group);
  const done = planning.items.filter((i) => i.done_at).length;
  return (
    <>
      <PageHeader title="Checklist" subtitle={`${planning.name} · ${done} de ${planning.items.length} prontos`} back={`/plans/${planning.id}`} />
      <GroupChips planning={planning} active={group} onPick={setPicked} />
      {items.length > 0 ? <ArrangeArea of="items" planningId={planning.id}><GroupedItems planning={planning} items={items} crew={crew} /></ArrangeArea> : <EmptyBox>Nada no checklist ainda.</EmptyBox>}
      <Button onPress={() => newItem(planning.id, group)}>Adicionar item</Button>
    </>
  );
}
