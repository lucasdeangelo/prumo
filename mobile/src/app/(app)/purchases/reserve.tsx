import { centsToInput } from "@domain/money";
import { useState } from "react";

import { useAction } from "@/lib/query";
import { Button, Card, Field, FormMessage, Input, Muted, PageHeader, Stack } from "@/ui/kit";
import { Screen } from "@/ui/screen";

type Data = { space: "meu" | "nosso"; balanceCents: number; targetCents: number | null; monthlyCents: number | null };

export default function Reserve() {
  return (
    <Screen<Data> path="purchases/reserve" keyboard gap={16}>
      {(d) => <ReserveView d={d} />}
    </Screen>
  );
}

function ReserveView({ d }: { d: Data }) {
  const { run, pending, state } = useAction("saveReserve");
  const money = (c: number | null) => (c ? centsToInput(c) : "");
  const [f, setF] = useState({ balance: money(d.balanceCents), target: money(d.targetCents), monthly: money(d.monthlyCents) });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  return (
    <>
      <PageHeader title="Reserva para imprevistos" subtitle={d.space === "nosso" ? "Nosso" : "Meu"} back="/purchases" />
      <Muted>O dinheiro separado para o que não dá para prever: um chuveiro que queima, um pneu, um remédio. Os imprevistos saem daqui.</Muted>
      <Card>
        <Stack>
          <Field label="Quanto já tem guardado"><Input value={f.balance} onChangeText={set("balance")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
          <Field label="Quanto querem ter na reserva (opcional)"><Input value={f.target} onChangeText={set("target")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
          <Field label="Quanto guardar por mês (opcional)" hint="Entra no planejado do mês."><Input value={f.monthly} onChangeText={set("monthly")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
          <FormMessage state={state} />
          <Button pending={pending} onPress={() => run(f)}>Salvar reserva</Button>
        </Stack>
      </Card>
    </>
  );
}
