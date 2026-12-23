import { notFound } from "next/navigation";

import { deleteStopAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { FilesSection, LinksSection } from "@/components/app/planning-attach";
import { ConfirmDelete } from "@/components/app/planning-form";
import { StopForm } from "@/components/app/planning-forms";
import { formatDayLabel } from "@/lib/domain/dates";
import { formatDayPicker } from "@/lib/domain/planning";
import { planningDays } from "@/lib/domain/planning";

export const metadata = { title: "Parada · Prumo" };

export default async function StopPage({ params }: { params: Promise<{ id: string; stopId: string }> }) {
  const { id, stopId } = await params;
  const { planning } = await openPlanning(id);
  const stop = planning.stops.find((s) => s.id === stopId);
  if (!stop) notFound();
  const days = planningDays(planning.starts_on, planning.ends_on, planning.stops.map((s) => s.day));
  return (
    <div className="grid gap-6">
      <PageHeader title={stop.title} subtitle={`${formatDayLabel(stop.day)} · ${planning.name}`} back={`/plans/${planning.id}/day/${stop.day}`} />
      <div id="links" className="scroll-mt-4"><LinksSection links={planning.links.filter((l) => l.stop_id === stop.id)} stopId={stop.id} /></div>
      <FilesSection planningId={planning.id} files={planning.files.filter((f) => f.stop_id === stop.id)} stopId={stop.id} />
      <section className="grid gap-4 border-t border-border pt-5">
        <h2 className="text-base font-semibold">Dados da parada</h2>
        <StopForm planningId={planning.id} day={stop.day} stop={stop} days={days.map((d) => ({ day: d, label: formatDayPicker(d) }))} />
        <ConfirmDelete action={deleteStopAction} hidden={{ id: stop.id, planning: planning.id, day: stop.day }} label="Apagar parada" question={`Apagar “${stop.title}” com os links e as fotos?`} />
      </section>
    </div>
  );
}
