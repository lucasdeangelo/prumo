import { useState } from "react";
import { Pressable, View } from "react-native";

import { formatBRL } from "@domain/money";
import { InstitutionMark } from "@/ui/finance";
import { UploadIcon } from "@/ui/icons";
import { FormatTag, InfoNote, Tagline } from "@/ui/imports";
import { Button, Card, Flex, Label, ListGroup, PageHeader, Press, Row, Stack, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Data = {
  partnerName: string | null;
  accounts: { id: string; name: string; institution: string | null; last4: string | null; balanceCents: number | null; lastMonth: string | null; importedOn: string; daysSince: number | null; stale: boolean; visibilityLabel: string }[];
  help: { bank: string; steps: string[] };
};

export default function ImportList() {
  return <Screen<Data> path="settings/import" gap={16}>{(d) => <ImportListView d={d} />}</Screen>;
}

function ImportListView({ d }: { d: Data }) {
  const [helpOpen, setHelpOpen] = useState(d.accounts.length === 0);
  return (
    <>
      <PageHeader back="/settings" />
      <Stack gap={6}>
        <Txt size={24} weight="medium" tracking={-0.48}>Importar extratos</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>Para bancos que não conectam pelo MeuPluggy. Você baixa o extrato no app do banco e manda aqui. Sem senha do banco, sem sincronização automática.</Txt>
      </Stack>

      {d.accounts.length > 0 ? (
        <Stack gap={8}>
          <View style={{ paddingHorizontal: 4 }}><Label>Suas contas por extrato</Label></View>
          <ListGroup>
            {d.accounts.map((a) => (
              <Press key={a.id} href={`/settings/import/new?account=${a.id}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60 }} pressedStyle={{ backgroundColor: colors.rowPress }}>
                <InstitutionMark name={a.institution ?? a.name} />
                <Flex style={{ gap: 3 }}>
                  <Txt size={13} weight="medium" numberOfLines={1}>{a.name}{a.last4 && !a.name.includes(a.last4) ? ` •• ${a.last4}` : ""}</Txt>
                  {a.stale ? (
                    <Txt size={12} color={colors.warning}>Último extrato há {a.daysSince} dias</Txt>
                  ) : (
                    <Txt size={12} color={colors.mutedForeground}>Último extrato: {a.lastMonth ?? "—"}, importado em {a.importedOn}</Txt>
                  )}
                  <Row gap={6}>
                    <Tagline>Importação manual</Tagline>
                    {d.partnerName ? <Tagline>{a.visibilityLabel}</Tagline> : null}
                  </Row>
                </Flex>
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  {a.balanceCents !== null ? <Txt size={13} weight="medium" tabular>{formatBRL(a.balanceCents)}</Txt> : null}
                  <Txt size={12} color={colors.primary}>Importar</Txt>
                </View>
              </Press>
            ))}
          </ListGroup>
        </Stack>
      ) : null}

      <Button href="/settings/import/new">
        <Row gap={8}><UploadIcon size={18} color={colors.primaryForeground} /><Txt size={16} weight="medium" color={colors.primaryForeground}>Importar um extrato</Txt></Row>
      </Button>

      <Card style={{ gap: 12 }}>
        <Txt size={16} weight="semibold">Formatos que o Prumo lê</Txt>
        <Row align="flex-start"><FormatTag>OFX</FormatTag><Flex><Txt size={13} lh={19} color={colors.mutedForeground}>O melhor: data, valor e descrição já vêm separados. Quase todo banco oferece.</Txt></Flex></Row>
        <Row align="flex-start"><FormatTag>CSV</FormatTag><Flex><Txt size={13} lh={19} color={colors.mutedForeground}>Planilha do extrato. Se as colunas forem diferentes, você indica qual é qual.</Txt></Flex></Row>
        <Row align="flex-start"><FormatTag>PDF</FormatTag><Flex><Txt size={13} lh={19} color={colors.mutedForeground}>Extrato em PDF do app. Lemos as linhas, e você confere antes de salvar.</Txt></Flex></Row>
      </Card>

      <Card style={{ gap: 8, padding: 16 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: helpOpen }} onPress={() => setHelpOpen((v) => !v)} style={{ minHeight: 28, justifyContent: "center" }}>
          <Txt size={13} weight="medium">Como baixar o extrato {d.help.bank === "seu banco" ? "no seu banco" : `no ${d.help.bank}`}</Txt>
        </Pressable>
        {helpOpen ? (
          <Stack gap={6}>
            {d.help.steps.map((s, i) => (
              <Txt key={s} size={13} lh={19} color={colors.mutedForeground}>{i + 1}. {s}</Txt>
            ))}
          </Stack>
        ) : null}
      </Card>

      <InfoNote>Se o banco voltar a funcionar no MeuPluggy, dá para trocar a conta para Open Finance sem perder o que já foi importado.</InfoNote>
    </>
  );
}
