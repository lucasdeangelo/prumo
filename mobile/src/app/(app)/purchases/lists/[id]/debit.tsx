import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useAction } from "@/lib/query";
import { Button, Flex, FormMessage, ListGroup, Muted, PageHeader, RadioCard, Row, Select, Stack, Txt } from "@/ui/kit";
import { DashedNote } from "@/ui/purchases";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Data = {
  listId: string;
  name: string;
  planName: string | null;
  estimateCents: number;
  debits: { id: string; merchant: string; date: string; dateLabel: string; cents: number }[];
  leftovers: { id: string; name: string }[];
  targets: { id: string; name: string }[];
};

export default function LinkDebit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen<Data> path={`purchases/lists/${id}/debit`} fallbackBack={`/purchases/lists/${id}`} gap={16}>
      {(d) => (
        <>
          <PageHeader title="Ligar débito à lista" subtitle={d.name} back={`/purchases/lists/${d.listId}`} />
          {d.debits.length ? (
            <>
              <Muted>Achamos compras no banco parecidas com esta lista{d.planName ? ` do plano ${d.planName}` : ""}. Mostramos só os seus débitos.</Muted>
              <DebitForm key={d.listId} d={d} />
            </>
          ) : (
            <Stack gap={12}>
              <DashedNote>Ainda não achamos o débito desta compra nas suas contas. Ele aparece aqui depois que o banco atualizar; se pagou com outro cartão, peça para quem pagou ligar pelo app.</DashedNote>
              <Button variant="outline" href={`/purchases/lists/${d.listId}`}>Voltar para a lista</Button>
            </Stack>
          )}
        </>
      )}
    </Screen>
  );
}

function DebitForm({ d }: { d: Data }) {
  const { run, pending, state } = useAction("linkListDebit");
  const [chosen, setChosen] = useState(d.debits[0]?.id ?? "");
  const [moves, setMoves] = useState<Record<string, string>>(() => Object.fromEntries(d.leftovers.map((i) => [i.id, d.targets[0]?.id ?? ""])));
  const debit = d.debits.find((x) => x.id === chosen);
  const diff = debit ? debit.cents - d.estimateCents : 0;
  return (
    <Stack gap={20}>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="É este o débito da compra?">
        <Txt size={14} weight="medium">É este o débito da compra?</Txt>
        {d.debits.map((x, i) => (
          <RadioCard key={x.id} selected={chosen === x.id} onPress={() => setChosen(x.id)} title={x.merchant} body={`${x.dateLabel}${i === 0 ? " · mais parecido" : ""}`} right={formatBRL(x.cents)} />
        ))}
      </View>

      {debit ? (
        <View style={{ gap: 6, borderRadius: radius.md, backgroundColor: colors.muted, paddingHorizontal: 16, paddingVertical: 12 }}>
          <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.mutedForeground}>Estimado na lista</Txt><Txt size={14} tabular>{formatBRL(d.estimateCents)}</Txt></Row>
          <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.mutedForeground}>Pago</Txt><Txt size={14} tabular>{formatBRL(debit.cents)}</Txt></Row>
          <Row style={{ justifyContent: "space-between" }}><Txt size={14} weight="medium">Diferença</Txt><Txt size={14} weight="medium" tabular>{diff > 0 ? "+" : diff < 0 ? "−" : ""}{formatBRL(Math.abs(diff))}</Txt></Row>
        </View>
      ) : null}

      {d.leftovers.length ? (
        <View style={{ gap: 8 }}>
          <Txt size={14} weight="medium">{d.leftovers.length} {d.leftovers.length === 1 ? "item ficou" : "itens ficaram"} de fora</Txt>
          <Txt size={13} color={colors.mutedForeground}>Escolha em qual lista cada um entra.</Txt>
          <ListGroup>
            {d.leftovers.map((item) => (
              <Row key={item.id} style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
                <Flex><Txt size={15} numberOfLines={1}>{item.name}</Txt></Flex>
                <View style={{ width: 168 }}>
                  <Select label={`Para onde vai ${item.name}`} value={moves[item.id] ?? ""} onChange={(v) => setMoves((m) => ({ ...m, [item.id]: v }))} options={[{ value: "", label: "Tirar da lista" }, ...d.targets.map((t) => ({ value: t.id, label: t.name }))]} />
                </View>
              </Row>
            ))}
          </ListGroup>
        </View>
      ) : null}

      <Muted size={13}>A lista fica salva junto do débito: dá para abrir e ver o que foi comprado.</Muted>
      <FormMessage state={state} />
      <Button pending={pending} disabled={!chosen} onPress={() => run({ listId: d.listId, transactionId: chosen, ...Object.fromEntries(Object.entries(moves).map(([k, v]) => [`move:${k}`, v])) })}>Ligar e salvar</Button>
    </Stack>
  );
}
