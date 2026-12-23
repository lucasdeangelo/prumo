import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { StopForm } from "@/components/app/planning-forms";
import { isIsoDate } from "@/lib/domain/dates";
import { formatDayPicker } from "@/lib/domain/planning";
import { planningDays } from "@/lib/domain/planning";

export const metadata = { title: "Nova parada · Prumo" };

export default async function NewStopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dia?: string }> }) {
  const [{ id }, { dia }] = await Promise.all([params, searchParams]);
  const { planning } = await openPlanning(id);
  const day = dia && isIsoDate(dia) ? dia : planning.starts_on;
  const days = planningDays(planning.starts_on, planning.ends_on, [...planning.stops.map((s) => s.day), day]);
  return (
    <div className="grid gap-6">
      <PageHeader title="Nova parada" subtitle={planning.name} back={`/plans/${planning.id}/day/${day}`} />
      <StopForm planningId={planning.id} day={day} days={days.map((d) => ({ day: d, label: formatDayPicker(d) }))} />
    </div>
  );
}
