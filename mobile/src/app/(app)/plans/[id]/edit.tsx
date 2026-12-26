import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useAction } from "@/lib/query";
import { Button, FormMessage, PageHeader } from "@/ui/kit";
import type { Opened } from "@/ui/planning";
import { ConfirmDelete, EditPlanningForm } from "@/ui/planning-forms";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Data = Opened & { goals: { id: string; name: string }[]; lists: { id: string; name: string }[] };

export default function EditPlanning() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen<Data> path={`plans/${id}/edit`} keyboard gap={24} fallbackBack="/plans">
      {({ planning, goals, lists }) => (
        <>
          <PageHeader title="Editar planejamento" subtitle={planning.name} back={`/plans/${planning.id}`} />
          <EditPlanningForm planning={planning} goals={goals} lists={lists} />
          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20 }}>
            <Status id={planning.id} done={planning.status === "done"} />
            <ConfirmDelete
              action="deletePlanning"
              fields={{ id: planning.id }}
              to="/plans"
              label="Apagar planejamento"
              question={`Apagar “${planning.name}” com o roteiro, o checklist e os arquivos? Não dá para desfazer.${planning.goal_id ? " A meta continua em Metas." : ""}`}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function Status({ id, done }: { id: string; done: boolean }) {
  const { run, pending, state } = useAction("planningStatus");
  return (
    <>
      <FormMessage state={state} />
      <Button variant="outline" pending={pending} onPress={() => run({ id, status: done ? "active" : "done" })}>{done ? "Reabrir planejamento" : "Concluir planejamento"}</Button>
    </>
  );
}
