import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";

import { useAction } from "@/lib/query";
import { InfoNote, StepHeader, Steps } from "@/ui/imports";
import { Button, Card, Checkbox, Field, FormMessage, Select, Stack, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Mapping = { header: boolean; date: number; description: number; amount: number; balance: number | null; invert: boolean };
type Data = {
  id: string;
  fileName: string;
  columns: { index: number; label: string; header: string }[];
  rows: string[][];
  mapping: Mapping;
  preview: { count: number; from: string | null; to: string | null };
};

export default function ImportColumns() {
  const params = useLocalSearchParams<Record<string, string>>();
  const { id, ...rest } = params;
  const query = new URLSearchParams(Object.entries(rest).filter(([, v]) => typeof v === "string") as [string, string][]).toString();
  return <Screen<Data> path={`settings/import/${id}/columns${query ? `?${query}` : ""}`} gap={16} fallbackBack={`/settings/import/${id}`}>{(d) => <ColumnsView d={d} />}</Screen>;
}

function ColumnsView({ d }: { d: Data }) {
  const save = useAction("saveImportMapping");
  const m = d.mapping;
  const options = d.columns.map((c) => ({ value: String(c.index), label: c.header ? `${c.label} · ${c.header}` : c.label }));
  // Each change asks the server again: the note says how many lines the columns read.
  const update = (key: string, value: string) => {
    const next: Record<string, string> = { header: m.header ? "1" : "0", date: String(m.date), description: String(m.description), amount: String(m.amount), balance: m.balance === null ? "" : String(m.balance), invert: m.invert ? "1" : "0" };
    next[key] = value;
    router.setParams(next);
  };
  return (
    <>
      <StepHeader back={`/settings/import/${d.id}`} step={1} />
      <Steps step={1} />
      <Stack gap={6}>
        <Txt size={24} weight="medium" tracking={-0.48}>Qual coluna é qual?</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>Não conhecemos o formato de {d.fileName}. Indique uma vez e o Prumo lembra nas próximas importações desta conta.</Txt>
      </Stack>

      <Card style={{ gap: 10, padding: 12 }}>
        <Txt size={12} color={colors.mutedForeground}>Primeiras linhas do arquivo</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={{ flexDirection: "row" }}>
              {d.columns.map((c) => (
                <Txt key={c.index} size={12} weight="medium" color={colors.mutedForeground} numberOfLines={1} style={{ width: 110, paddingHorizontal: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>{c.label}</Txt>
              ))}
            </View>
            {d.rows.map((row, i) => (
              <View key={i} style={{ flexDirection: "row" }}>
                {row.map((cell, j) => (
                  <Txt key={j} size={12} numberOfLines={1} style={{ width: 110, paddingHorizontal: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>{cell}</Txt>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </Card>

      <Stack gap={10}>
        <Field label="Data · dia/mês/ano"><Select value={String(m.date)} onChange={(v) => update("date", v)} options={options} label="Data" /></Field>
        <Field label="Descrição"><Select value={String(m.description)} onChange={(v) => update("description", v)} options={options} label="Descrição" /></Field>
        <Field label={`Valor · ${m.invert ? "positivo é saída" : "negativo é saída"}`}><Select value={String(m.amount)} onChange={(v) => update("amount", v)} options={options} label="Valor" /></Field>
        <Field label="Saldo (opcional, ajuda a conferir)"><Select value={m.balance === null ? "" : String(m.balance)} onChange={(v) => update("balance", v)} options={[{ value: "", label: "Não tem" }, ...options]} label="Saldo" /></Field>
        <Checkbox checked={m.invert} onChange={(v) => update("invert", v ? "1" : "0")}>Gastos aparecem como valor positivo (fatura de cartão)</Checkbox>
        <Checkbox checked={m.header} onChange={(v) => update("header", v ? "1" : "0")}>A primeira linha é o título das colunas</Checkbox>
      </Stack>

      {d.preview.count > 0 ? (
        <InfoNote tone="green">{`Com isso, lemos ${d.preview.count} ${d.preview.count === 1 ? "lançamento" : "lançamentos"}${d.preview.from ? ` de ${d.preview.from} a ${d.preview.to}` : ""}.`}</InfoNote>
      ) : (
        <InfoNote tone="warn">Com essas colunas não lemos nenhum lançamento. Confira qual é a data e qual é o valor.</InfoNote>
      )}
      <FormMessage state={save.state} />
      <Button
        pending={save.pending}
        onPress={() => save.run({ id: d.id, header: m.header, date: m.date, description: m.description, amount: m.amount, balance: m.balance === null ? "" : m.balance, invert: m.invert })}
      >
        Continuar
      </Button>
    </>
  );
}
