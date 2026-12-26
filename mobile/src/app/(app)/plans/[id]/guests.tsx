import { guestCounts } from "@domain/planning";
import { View } from "react-native";

import { useTaps } from "@/lib/query";
import { ArrangeArea, ArrangeList, useRowTap } from "@/ui/arrange";
import { PageHeader, Press, Row, Txt } from "@/ui/kit";
import { EmptyBox, PlanScreen, type Guest } from "@/ui/planning";
import { AddRow, RemoveButton } from "@/ui/planning-files";
import { GuestForm } from "@/ui/planning-forms";
import { listBox } from "@/ui/planning-rows";
import { colors, radius } from "@/ui/theme";

const ANSWERS = [["pending", "Sem resposta"], ["yes", "Vem"], ["no", "Não vem"]] as const;

export default function PlanningGuests() {
  const removal = useTaps("deleteGuest");
  return (
    <PlanScreen keyboard>
      {({ planning }) => {
        const counts = guestCounts(planning.guests);
        const guests = planning.guests.filter((g) => !removal.tapped(g.id));
        return (
          <>
            <PageHeader title="Convidados" subtitle={`${planning.name} · ${counts.yes} de ${counts.total} ${counts.yes === 1 ? "confirmado" : "confirmados"}`} back={`/plans/${planning.id}`} />
            {guests.length > 0 ? (
              <ArrangeArea of="guests" planningId={planning.id}>
                <View style={listBox}>
                  <ArrangeList rows={guests.map((g) => ({ id: g.id, title: g.name, zone: "", render: (arranging) => <GuestContent guest={g} arranging={arranging} onRemove={() => removal.tap(g.id, "gone", { id: g.id })} /> }))} />
                </View>
              </ArrangeArea>
            ) : <EmptyBox>Ninguém na lista ainda. Uma linha pode valer por uma família inteira.</EmptyBox>}
            <AddRow label="Adicionar convidado" open={planning.guests.length === 0}><GuestForm planningId={planning.id} /></AddRow>
          </>
        );
      }}
    </PlanScreen>
  );
}

function GuestContent({ guest, arranging, onRemove }: { guest: Guest; arranging: boolean; onRemove: () => void }) {
  const answer = useTaps("guestStatus");
  const tap = useRowTap();
  const status = answer.tapped("status") ?? guest.status;
  // While arranging, only the answer given: there is no room for the three.
  const away = (hidden: boolean) => (arranging && hidden ? ({ display: "none" } as const) : undefined);
  return (
    <View style={{ gap: 6, paddingVertical: 10, paddingLeft: arranging ? 54 : 16, paddingRight: arranging ? 54 : 4 }}>
      <Row gap={8} style={{ minHeight: 44 }}>
        <Txt size={15} weight="medium" numberOfLines={arranging ? 1 : 3} style={{ flex: 1 }}>
          {guest.name}
          {guest.people > 1 ? <Txt size={15} color={colors.mutedForeground}> · {guest.people} pessoas</Txt> : null}
        </Txt>
        <View collapsable={false} style={away(true)}><RemoveButton label={`Tirar ${guest.name} da lista`} onPress={tap(onRemove)} /></View>
      </Row>
      <View accessibilityRole="radiogroup" accessibilityLabel={`Resposta de ${guest.name}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {ANSWERS.map(([value, label]) => {
          const on = status === value;
          return (
            <View key={value} collapsable={false} style={away(!on)}>
              <Press onPress={tap(() => answer.tap("status", value, { id: guest.id, status: value }))} style={{ minHeight: 44, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: on ? colors.foreground : colors.border, backgroundColor: on ? colors.foreground : colors.card, paddingHorizontal: 14 }}>
                <Txt size={13} weight="medium" color={on ? colors.background : colors.foreground}>{label}</Txt>
              </Press>
            </View>
          );
        })}
      </View>
    </View>
  );
}
