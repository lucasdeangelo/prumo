import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useAction } from "@/lib/query";
import { Amount } from "@/ui/finance";
import { Line, StepHeader, Steps } from "@/ui/imports";
import { Button, Flex, FormMessage, ListGroup, Pill, Row, SectionHeader, Select, Stack, TextLink, ToggleRow, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Item = {
  index: number;
  dateLabel: string;
  description: string;
  amountCents: number;
  status: "new" | "review" | "existing";
  tagId: string | null;
  tagName: string | null;
  category: string | null;
  uncertain: boolean;
  existing: { label: string; source: string } | null;
};
type Data = {
  id: string;
  accountName: string;
  period: string;
  applyRules: boolean;
  counts: { read: number; new: number; existing: number; review: number };
  toImport: number;
  totals: { inCents: number; outCents: number; startCents: number | null; endCents: number | null; consistent: boolean | null };
  hasBalance: boolean;
  tags: { id: string; name: string }[];
  items: Item[];
};

const SOURCE_TEXT: Record<string, string> = { whatsapp: "você lançou pelo WhatsApp", manual: "você lançou no app", import: "já veio de um extrato", pluggy: "veio do banco (Open Finance)" };
const CATEGORY_TEXT: Record<string, string> = { rule: "pela sua regra", keyword: "pelo nome" };

export default function ImportReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen<Data> path={`settings/import/${id}/review`} gap={16} fallbackBack={`/settings/import/${id}`}>{(d) => <ReviewView d={d} />}</Screen>;
}

function ReviewView({ d }: { d: Data }) {
  const confirm = useAction("confirmImport");
  const rules = useAction("importRules");
  const [filter, setFilter] = useState<Item["status"] | null>(null);
  const [allNew, setAllNew] = useState(false);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const groups = useMemo(() => ({ review: d.items.filter((i) => i.status === "review"), new: d.items.filter((i) => i.status === "new"), existing: d.items.filter((i) => i.status === "existing") }), [d.items]);
  const skipped = Object.values(choices).filter((v) => v === "skip").length;
  const count = d.toImport - skipped;
  const t = d.totals;
  const note =
    t.consistent === true ? "Bate com o saldo do extrato. Nenhum lançamento faltando."
    : t.consistent === false ? "Os saldos linha a linha não batem com os valores: pode faltar algum lançamento no arquivo."
    : d.hasBalance ? "Saldo do início calculado a partir do saldo final do extrato."
    : "O arquivo não traz o saldo. O saldo da conta não muda.";
  const tagOptions = d.tags.map((x) => ({ value: x.id, label: x.name }));
  const shownNew = allNew ? groups.new : groups.new.slice(0, 4);

  return (
    <>
      <StepHeader back={`/settings/import/${d.id}`} step={2} />
      <Steps step={2} />
      <Stack gap={6}>
        <Txt size={24} weight="medium" tracking={-0.48}>Confira antes de salvar</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>{d.accountName} · {d.period} · {d.counts.read} {d.counts.read === 1 ? "lançamento lido" : "lançamentos lidos"}</Txt>
      </Stack>

      <Row gap={8}>
        <Counter n={groups.new.length} label="novos" active={filter === "new"} onPress={() => setFilter(filter === "new" ? null : "new")} />
        <Counter n={groups.existing.length} label="já no Prumo" active={filter === "existing"} onPress={() => setFilter(filter === "existing" ? null : "existing")} />
        <Counter n={groups.review.length} label="para revisar" warn active={filter === "review"} onPress={() => setFilter(filter === "review" ? null : "review")} />
      </Row>

      <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 6 }}>
        {t.startCents !== null ? <Line label="Saldo no início" first>{formatBRL(t.startCents)}</Line> : null}
        <Line label="Entradas" first={t.startCents === null}><Txt size={14} tabular color={colors.success}>+{formatBRL(t.inCents)}</Txt></Line>
        <Line label="Saídas">{`−${formatBRL(t.outCents)}`}</Line>
        {t.endCents !== null ? <Line label="Saldo final" strong>{formatBRL(t.endCents)}</Line> : null}
        <Txt size={12} color={t.consistent === false ? colors.warning : colors.mutedForeground} style={{ paddingBottom: 10 }}>{note}</Txt>
      </View>

      <ToggleRow title="Aplicar suas regras de categoria" body="As mesmas de Tags e regras" on={d.applyRules} disabled={rules.pending} onPress={() => rules.run({ id: d.id, on: d.applyRules ? "false" : "true" })} />

      {groups.review.length > 0 && (!filter || filter === "review") ? (
        <Stack gap={8}>
          <SectionHeader title="Para revisar" action={<Txt size={12} color={colors.mutedForeground}>{String(groups.review.length)}</Txt>} />
          <ListGroup>
            {groups.review.map((item) => (
              <View key={item.index} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
                <ItemLine item={item} pill={item.uncertain ? "Confira se é entrada ou saída" : "Confira a categoria"} />
                <Select
                  value={choices[item.index] ?? item.tagId ?? ""}
                  onChange={(v) => setChoices((c) => ({ ...c, [item.index]: v }))}
                  options={[...(item.tagId ? [] : [{ value: "", label: "Sem tag" }]), ...tagOptions, { value: "skip", label: "Não importar esta linha" }]}
                  label={`Tag de ${item.description}`}
                />
              </View>
            ))}
          </ListGroup>
        </Stack>
      ) : null}

      {groups.new.length > 0 && (!filter || filter === "new") ? (
        <Stack gap={8}>
          <SectionHeader title="Novos" action={<Txt size={12} color={colors.mutedForeground}>{groups.new.length > shownNew.length ? `mostrando ${shownNew.length} de ${groups.new.length}` : String(groups.new.length)}</Txt>} />
          <ListGroup>
            {shownNew.map((item) => (
              <View key={item.index} style={{ paddingHorizontal: 16, paddingVertical: 12 }}><ItemLine item={item} /></View>
            ))}
          </ListGroup>
          {groups.new.length > shownNew.length ? <TextLink onPress={() => setAllNew(true)}>{`Ver todos os ${groups.new.length}`}</TextLink> : null}
        </Stack>
      ) : null}

      {groups.existing.length > 0 && (!filter || filter === "existing") ? (
        <Stack gap={8}>
          <SectionHeader title="Já estão no Prumo" action={<Txt size={12} color={colors.mutedForeground}>{`${groups.existing.length} · ficam de fora`}</Txt>} />
          <ListGroup>
            {groups.existing.map((item) => (
              <View key={item.index} style={{ paddingHorizontal: 16, paddingVertical: 12, opacity: 0.6 }}><ItemLine item={item} pill="Já está no Prumo · não entra" muted /></View>
            ))}
          </ListGroup>
        </Stack>
      ) : null}

      <FormMessage state={confirm.state} />
      <Button
        variant={count === 0 ? "secondary" : "default"}
        pending={confirm.pending}
        pendingText="Importando…"
        onPress={() => confirm.run({ id: d.id, ...Object.fromEntries(Object.entries(choices).map(([k, v]) => [`tag_${k}`, v])) })}
      >
        {count === 0 ? "Nada novo para importar" : `Importar ${count} ${count === 1 ? "lançamento" : "lançamentos"}`}
      </Button>
      <Txt size={12} color={colors.mutedForeground} center>
        {`${d.counts.new} ${d.counts.new === 1 ? "novo" : "novos"}${groups.review.length ? ` + ${groups.review.length - skipped} para revisar` : ""}. Dá para desfazer a importação depois.`}
      </Txt>
    </>
  );
}

function Counter({ n, label, active, warn, onPress }: { n: number; label: string; active: boolean; warn?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ flex: 1, padding: 12, gap: 2, borderRadius: radius.lg, borderWidth: active ? 1.5 : 1, borderColor: active ? colors.primary : warn ? "#ebddb8" : colors.border, backgroundColor: warn ? "#fbf6ea" : colors.card }}
    >
      <Txt size={22} weight="medium" tabular color={warn ? colors.warningFg : colors.foreground}>{String(n)}</Txt>
      <Txt size={12} color={warn ? colors.warningFg : colors.mutedForeground}>{label}</Txt>
    </Pressable>
  );
}

function ItemLine({ item, pill, muted }: { item: Item; pill?: string; muted?: boolean }) {
  const detail = item.existing ? SOURCE_TEXT[item.existing.source] ?? "já registrado" : item.tagName ? `${item.tagName}${item.category && CATEGORY_TEXT[item.category] ? ` · ${CATEGORY_TEXT[item.category]}` : ""}` : "sem categoria";
  return (
    <Row>
      <Flex style={{ gap: 3 }}>
        <Txt size={13} weight="medium" numberOfLines={1}>{item.description}</Txt>
        <Txt size={12} color={colors.mutedForeground}>{item.dateLabel} · {detail}</Txt>
        {pill ? <View style={{ alignSelf: "flex-start" }}><Pill bg={muted ? colors.subtle : colors.warningBg} color={muted ? "#4a4e48" : colors.warningFg}>{pill}</Pill></View> : null}
      </Flex>
      <Amount cents={Math.abs(item.amountCents)} type={item.amountCents > 0 ? "credit" : "debit"} size={13} />
    </Row>
  );
}
