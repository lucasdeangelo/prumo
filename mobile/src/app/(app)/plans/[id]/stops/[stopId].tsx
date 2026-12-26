import { formatDayLabel } from "@domain/dates";
import { formatDayPicker, planningDays } from "@domain/planning";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { EmptyState, PageHeader, Txt } from "@/ui/kit";
import { PlanScreen } from "@/ui/planning";
import { FilesSection, LinksSection } from "@/ui/planning-files";
import { ConfirmDelete, StopForm } from "@/ui/planning-forms";
import { colors } from "@/ui/theme";

export default function StopPage() {
  const { stopId } = useLocalSearchParams<{ stopId: string }>();
  return (
    <PlanScreen keyboard gap={24}>
      {({ planning }) => {
        const base = `/plans/${planning.id}`;
        const stop = planning.stops.find((s) => s.id === stopId);
        if (!stop) return <><PageHeader back={base} /><EmptyState title="Não encontrado">Essa parada não existe mais.</EmptyState></>;
        const days = planningDays(planning.starts_on, planning.ends_on, planning.stops.map((s) => s.day));
        const day = `${base}/day/${stop.day}`;
        return (
          <>
            <PageHeader title={stop.title} subtitle={`${formatDayLabel(stop.day)} · ${planning.name}`} back={day} />
            <LinksSection links={planning.links.filter((l) => l.stop_id === stop.id)} stopId={stop.id} />
            <FilesSection planningId={planning.id} files={planning.files.filter((f) => f.stop_id === stop.id)} stopId={stop.id} />
            <View style={{ gap: 16, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20 }}>
              <Txt size={16} weight="semibold">Dados da parada</Txt>
              <StopForm planningId={planning.id} day={stop.day} stop={stop} days={days.map((d) => ({ value: d, label: formatDayPicker(d) }))} />
              <ConfirmDelete action="deleteStop" fields={{ id: stop.id, planning: planning.id, day: stop.day }} to={day} label="Apagar parada" question={`Apagar “${stop.title}” com os links e as fotos?`} />
            </View>
          </>
        );
      }}
    </PlanScreen>
  );
}
