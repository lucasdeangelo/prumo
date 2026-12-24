import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useAction, useTaps } from "@/lib/query";
import { CheckIcon } from "@/ui/icons";
import { InfoNote, Line, StepHeader, Steps } from "@/ui/imports";
import { Button, Stack, ToggleRow, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Data = {
  id: string;
  status: "imported" | "undone";
  title: string;
  imported: number;
  skipped: number;
  balanceCents: number | null;
  oursCount: number;
  oursCents: number;
  partnerName: string | null;
  account: { id: string; name: string; visibilityLabel: string; reminder: boolean } | null;
  month: string | null;
  nextMonth: string | null;
};

export default function ImportDone() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen<Data> path={`settings/import/${id}/done`} gap={16} fallbackBack="/settings/import">{(d) => <DoneView d={d} />}</Screen>;
}

function DoneView({ d }: { d: Data }) {
  const undo = useAction("undoImport");
  const reminder = useTaps("statementReminder");
  const reminding = reminder.tapped("on") ? reminder.tapped("on") === "true" : Boolean(d.account?.reminder);
  if (d.status === "undone") {
    return (
      <>
        <StepHeader back="/settings/import" />
        <Txt size={24} weight="medium" tracking={-0.48}>Importação desfeita</Txt>
        <Txt size={14} color={colors.mutedForeground}>Os lançamentos desse extrato saíram do Prumo.</Txt>
        <Button href="/settings/import">Voltar</Button>
      </>
    );
  }
  return (
    <>
      <StepHeader step={3} />
      <Steps step={3} />
      <Stack gap={12} style={{ paddingTop: 12 }}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center" }}>
          <CheckIcon size={28} color={colors.primary} strokeWidth={2.2} />
        </View>
        <Txt size={24} weight="medium" tracking={-0.48}>{d.title}</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>
          {d.imported === 0 ? "Nenhum lançamento novo: tudo já estava no Prumo." : `${d.imported} ${d.imported === 1 ? "lançamento entrou" : "lançamentos entraram"}.`}
          {d.balanceCents !== null ? ` O saldo da conta agora é ${formatBRL(d.balanceCents)}, igual ao do extrato.` : ""}
        </Txt>
      </Stack>

      <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 6 }}>
        {d.oursCount > 0 ? <Line label="Foram para o Nosso" first>{`${d.oursCount} · ${formatBRL(d.oursCents)}`}</Line> : null}
        <Line label="Ficaram no Meu" first={d.oursCount === 0}>{String(d.imported - d.oursCount)}</Line>
        {d.skipped > 0 ? <Line label="Ficaram de fora">{String(d.skipped)}</Line> : null}
        {d.partnerName && d.account ? <Line label={`${d.partnerName} vê desta conta`}>{d.account.visibilityLabel}</Line> : null}
      </View>

      {d.account ? (
        <ToggleRow
          title="Lembrar de importar"
          body="Todo dia 1º, avisamos no WhatsApp para mandar o extrato do mês"
          on={reminding}
          onPress={() => reminder.tap("on", reminding ? "false" : "true", { account: d.account!.id, on: reminding ? "false" : "true" })}
        />
      ) : null}

      <InfoNote tone="plain">{`Contas por extrato não se atualizam sozinhas. ${d.nextMonth ? `Lançamentos de ${d.nextMonth} aparecem` : "Lançamentos novos aparecem"} quando você mandar o próximo extrato, ou se lançar pelo WhatsApp.`}</InfoNote>

      <Button href={d.month ? `/monthly/${d.month}` : "/monthly"}>Ver no Mês</Button>
      <Button variant="ghost" color={colors.primary} pending={undo.pending} pendingText="Desfazendo…" onPress={() => undo.run({ id: d.id })}>Desfazer importação</Button>
    </>
  );
}
