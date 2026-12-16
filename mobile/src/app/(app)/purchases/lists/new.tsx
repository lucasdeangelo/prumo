import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useAction } from "@/lib/query";
import { Button, Card, Checkbox, Field, FormMessage, Input, PageHeader, Select, Stack, Txt } from "@/ui/kit";
import { SpaceChoice } from "@/ui/purchase-forms";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Data = { kind: "market" | "diverse"; partnerName: string | null; space: "meu" | "nosso"; plans: { id: string; name: string }[] };

export default function NewList() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  return (
    <Screen<Data> path={`purchases/lists/new?tipo=${tipo === "diversa" ? "diversa" : "mercado"}`} keyboard gap={0}>
      {(d) => (
        <>
          <PageHeader title={d.kind === "market" ? "Lista de mercado" : "Lista diversa"} back="/purchases/lists" />
          <Card><ListForm key={d.kind} d={d} /></Card>
        </>
      )}
    </Screen>
  );
}

function ListForm({ d }: { d: Data }) {
  const { run, pending, state } = useAction("createList");
  const [space, setSpace] = useState(d.space);
  const [surprise, setSurprise] = useState(false);
  const [f, setF] = useState({ name: "", planId: d.plans[0]?.id ?? "", budget: "", note: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  return (
    <Stack gap={20}>
      <Field label="Nome"><Input value={f.name} onChangeText={set("name")} maxLength={80} placeholder={d.kind === "market" ? "Lista do mês · atacado" : "Enxoval da casa nova"} /></Field>
      {d.kind === "market" ? (
        <Field label="Plano ligado (opcional)" hint="O débito da compra conta para esse plano.">
          <Select label="Plano ligado" value={f.planId} onChange={set("planId")} options={[{ value: "", label: "Nenhum" }, ...d.plans.map((p) => ({ value: p.id, label: p.name }))]} />
        </Field>
      ) : (
        <>
          <Field label="Orçamento (opcional)"><Input value={f.budget} onChangeText={set("budget")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
          <Field label="Observação (opcional)"><Input value={f.note} onChangeText={set("note")} maxLength={120} placeholder="Mudança em fevereiro" /></Field>
        </>
      )}
      {d.partnerName ? <SpaceChoice value={space} onChange={setSpace} partnerName={d.partnerName} /> : null}
      {d.partnerName && d.kind === "diverse" ? (
        <Checkbox checked={surprise} onChange={setSurprise} boxed>
          <Txt size={15} weight="medium">Modo surpresa</Txt>
          <Txt size={13} color={colors.mutedForeground}>No Nosso, {d.partnerName} não vê esta lista, nem que ela existe.</Txt>
        </Checkbox>
      ) : null}
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ kind: d.kind, space, name: f.name, ...(d.kind === "market" ? { planId: f.planId } : { budget: f.budget, note: f.note, surprise }) })}>Criar lista</Button>
    </Stack>
  );
}
