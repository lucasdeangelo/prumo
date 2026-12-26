import { isIsoDate } from "@domain/dates";
import { formatDayPicker, planningDays } from "@domain/planning";
import { useLocalSearchParams } from "expo-router";

import { PageHeader } from "@/ui/kit";
import { PlanScreen } from "@/ui/planning";
import { StopForm } from "@/ui/planning-forms";

export default function NewStop() {
  const { dia } = useLocalSearchParams<{ dia?: string }>();
  return (
    <PlanScreen keyboard gap={24}>
      {({ planning }) => {
        const day = dia && isIsoDate(dia) ? dia : planning.starts_on;
        const days = planningDays(planning.starts_on, planning.ends_on, [...planning.stops.map((s) => s.day), day]);
        return (
          <>
            <PageHeader title="Nova parada" subtitle={planning.name} back={`/plans/${planning.id}/day/${day}`} />
            <StopForm planningId={planning.id} day={day} days={days.map((d) => ({ value: d, label: formatDayPicker(d) }))} />
          </>
        );
      }}
    </PlanScreen>
  );
}
