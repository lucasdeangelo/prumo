import { formatBRL, parseBRL } from "@domain/money";
import { KIND_HINT, KIND_ONE, monthWord, PLANNING_KINDS, savingPlan, TEMPLATES, templateItems, type PlanningKind } from "@domain/planning";
import { useState } from "react";
import { View } from "react-native";

import { useAction } from "@/lib/query";
import { Pair, useFields } from "@/ui/forms";
import { CheckIcon } from "@/ui/icons";
import { Button, DateInput, Field, FormMessage, Input, PageHeader, Press, RadioCard, Stack, ToggleRow, Txt } from "@/ui/kit";
import { TimeInput } from "@/ui/planning-forms";
import { SpaceChoice } from "@/ui/purchase-forms";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Data = { today: string; partnerName: string | null; space: "meu" | "nosso"; canSave: boolean };

const onByDefault = (kind: PlanningKind) => TEMPLATES[kind].filter((t) => t.on).map((t) => t.id);
const NAME_HINT: Record<PlanningKind, string> = { trip: "Viagem de aniversário", event: "Casamento da Bia", party: "Chá de casa nova" };

export default function NewPlanning() {
  return (
    <Screen<Data> path="plans/new" keyboard fallbackBack="/plans">
      {(d) => (
        <>
          <PageHeader title="Novo planejamento" back="/plans" />
          <PlanningForm d={d} />
        </>
      )}
    </Screen>
  );
}

function PlanningForm({ d }: { d: Data }) {
  const { run, pending, state } = useAction("createPlanning");
  const [kind, setKind] = useState<PlanningKind>("trip");
  const [chosen, setChosen] = useState<string[]>(onByDefault("trip"));
  const [space, setSpace] = useState(d.space);
  const [withGoal, setWithGoal] = useState(false);
  const [f, set] = useFields({ name: "", place: "", startsOn: "", endsOn: "", startTime: "", budget: "" });
  const trip = kind === "trip";
  const count = templateItems(kind, chosen, f.startsOn || d.today, d.today).length;
  const plan = savingPlan(parseBRL(f.budget), f.startsOn || null, d.today);

  const submit = () =>
    run({
      ...f,
      kind,
      endsOn: trip ? f.endsOn : "",
      startTime: trip ? "" : f.startTime,
      space: d.partnerName ? space : "meu",
      template: chosen,
      withGoal: withGoal && Boolean(plan),
    });

  return (
    <Stack gap={20}>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        <Txt size={14} weight="medium">{d.partnerName ? "O que vocês estão planejando?" : "O que você está planejando?"}</Txt>
        {PLANNING_KINDS.map((k) => <RadioCard key={k} selected={kind === k} onPress={() => { setKind(k); setChosen(onByDefault(k)); }} title={KIND_ONE[k]} body={KIND_HINT[k]} />)}
      </View>

      <Field label="Nome"><Input value={f.name} onChangeText={set("name")} maxLength={80} placeholder={NAME_HINT[kind]} /></Field>
      <Field label="Destino ou endereço"><Input value={f.place} onChangeText={set("place")} maxLength={160} placeholder={trip ? "Salvador, BA" : "Rua, número e cidade"} /></Field>
      <Pair>
        <Field label={trip ? "Ida" : "Data"}>
          <DateInput value={f.startsOn} placeholder="Escolha" onChange={(day) => { set("startsOn")(day); if (f.endsOn && f.endsOn < day) set("endsOn")(day); }} />
        </Field>
        {trip ? <Field label="Volta"><DateInput value={f.endsOn} placeholder="Escolha" onChange={set("endsOn")} /></Field> : <Field label="Horário"><TimeInput value={f.startTime} onChange={set("startTime")} /></Field>}
      </Pair>
      <Field label="Orçamento" hint="Opcional. O roteiro e o checklist somam contra ele."><Input value={f.budget} onChangeText={set("budget")} keyboardType="decimal-pad" placeholder="10.000,00" /></Field>

      <View style={{ gap: 8 }}>
        <Txt size={14} weight="medium">Começar com um checklist pronto</Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {TEMPLATES[kind].map((t) => {
            const on = chosen.includes(t.id);
            return (
              <Press key={t.id} onPress={() => setChosen(on ? chosen.filter((c) => c !== t.id) : [...chosen, t.id])} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, borderWidth: 1, borderColor: on ? colors.foreground : colors.border, backgroundColor: on ? colors.foreground : colors.card, paddingHorizontal: 16 }}>
                {on ? <CheckIcon size={14} color={colors.background} strokeWidth={2.4} /> : null}
                <Txt size={13} weight="medium" color={on ? colors.background : colors.foreground}>{t.label}</Txt>
              </Press>
            );
          })}
        </View>
        <Txt size={13} color={colors.mutedForeground}>{count === 0 ? "O checklist começa vazio." : `${count} ${count === 1 ? "item sugerido" : "itens sugeridos"}. Dá para editar, apagar e adicionar depois.`}</Txt>
      </View>

      {d.canSave ? (
        <ToggleRow
          title="Criar meta para juntar o dinheiro"
          body={plan ? `${formatBRL(plan.monthlyCents)} por mês até ${monthWord(plan.deadline)}` : f.startsOn && parseBRL(f.budget) ? "A data está próxima demais para uma meta mensal." : "Preencha a data e o orçamento."}
          on={withGoal && Boolean(plan)}
          disabled={!plan}
          onPress={() => setWithGoal(!withGoal)}
        />
      ) : null}
      {d.partnerName ? <SpaceChoice value={space} onChange={setSpace} partnerName={d.partnerName} /> : null}
      <FormMessage state={state} />
      <Button pending={pending} pendingText="Criando…" onPress={submit}>Criar planejamento</Button>
    </Stack>
  );
}
