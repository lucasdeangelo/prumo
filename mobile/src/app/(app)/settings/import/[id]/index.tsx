import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { useAction } from "@/lib/query";
import { InstitutionMark } from "@/ui/finance";
import { CheckIcon, FileIcon, PlusIcon } from "@/ui/icons";
import { Line, StepHeader, Steps } from "@/ui/imports";
import { Button, Flex, FormMessage, Label, Row, Stack, TextLink, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Data = {
  id: string;
  fileName: string;
  sizeLabel: string;
  known: boolean;
  recognized: { bank: string | null; last4: string | null; period: string | null; count: number | null; balanceCents: number | null };
  accounts: { id: string; name: string; institution: string | null; last4: string | null; note: string | null }[];
  suggested: string;
  newAccountName: string;
};

export default function ImportDraft() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen<Data> path={`settings/import/${id}`} gap={16} fallbackBack="/settings/import">{(d) => <DraftView d={d} />}</Screen>;
}

function Option({ selected, onPress, mark, title, body }: { selected: boolean; onPress: () => void; mark: React.ReactNode; title: string; body?: string | null }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: selected ? 1.5 : 1, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? "#f2f6f4" : colors.card }}
    >
      {mark}
      <Flex>
        <Txt size={14} weight="medium" numberOfLines={1}>{title}</Txt>
        {body ? <Txt size={12} color={colors.mutedForeground} numberOfLines={1}>{body}</Txt> : null}
      </Flex>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 1.5, borderColor: selected ? colors.primary : "#c9ccc6" }} />
    </Pressable>
  );
}

function DraftView({ d }: { d: Data }) {
  const choose = useAction("chooseImportAccount");
  const [choice, setChoice] = useState(d.suggested);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? d.accounts : d.accounts.filter((a) => a.id === d.suggested).slice(0, 1);
  const r = d.recognized;
  return (
    <>
      <StepHeader back="/settings/import/new" step={1} />
      <Steps step={1} />
      <Stack gap={6}>
        <Txt size={24} weight="medium" tracking={-0.48}>Mande o extrato</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>O Prumo reconhece o banco, a conta e o período pelo arquivo.</Txt>
      </Stack>

      <View style={{ borderWidth: 1.5, borderColor: colors.primary, borderRadius: radius.lg, backgroundColor: colors.card, padding: 18, gap: 12 }}>
        <Row>
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center" }}><FileIcon size={20} color="#4a4e48" /></View>
          <Flex>
            <Txt size={13} weight="medium" numberOfLines={1}>{d.fileName}</Txt>
            <Txt size={12} color={colors.mutedForeground}>{d.sizeLabel} · lido agora</Txt>
          </Flex>
          <CheckIcon size={20} color={colors.success} strokeWidth={2.2} />
        </Row>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }} />
        <Label>Reconhecemos</Label>
        <View>
          <Line label="Banco" first>{r.bank ?? "Não informado"}</Line>
          {r.last4 ? <Line label="Conta">{`•• ${r.last4}`}</Line> : null}
          {d.known ? (
            <>
              <Line label="Período">{r.period ?? "—"}</Line>
              <Line label="Lançamentos">{String(r.count ?? 0)}</Line>
              {r.balanceCents !== null ? <Line label="Saldo final no extrato">{formatBRL(r.balanceCents)}</Line> : null}
            </>
          ) : (
            <Line label="Colunas">você indica a seguir</Line>
          )}
        </View>
      </View>

      <Stack gap={8}>
        <View style={{ paddingHorizontal: 4 }}><Txt size={13} weight="medium">Entra em qual conta do Prumo?</Txt></View>
        {visible.map((a) => (
          <Option key={a.id} selected={choice === a.id} onPress={() => setChoice(a.id)} mark={<InstitutionMark name={a.institution ?? a.name} />} title={`${a.name}${a.last4 && !a.name.includes(a.last4) ? ` •• ${a.last4}` : ""}`} body={a.note} />
        ))}
        <Option
          selected={choice === "new"}
          onPress={() => setChoice("new")}
          mark={<View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center" }}><PlusIcon size={18} color="#4a4e48" /></View>}
          title="Criar nova conta"
          body={d.newAccountName}
        />
        {!showAll && d.accounts.length > visible.length ? <TextLink onPress={() => setShowAll(true)}>Outra conta do Prumo</TextLink> : null}
      </Stack>
      <FormMessage state={choose.state} />
      <Button pending={choose.pending} pendingText="Lendo…" onPress={() => choose.run({ id: d.id, account: choice })}>{d.known ? "Ler lançamentos" : "Indicar as colunas"}</Button>
    </>
  );
}
