import { formatBRL } from "@domain/money";
import { View } from "react-native";

import { SpaceSwitcher } from "@/ui/finance";
import { ChevronRightIcon, PlusIcon } from "@/ui/icons";
import { Button, Flex, HideValuesButton, ListGroup, Muted, PageHeader, Press, SectionHeader, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { colors, type Person } from "@/ui/theme";

type Data = {
  space: "meu" | "nosso";
  me: Person | null;
  partner: Person | null;
  open: { id: string; name: string; caption: string; cents: number }[];
  done: { id: string; name: string; caption: string; cents: number | null }[];
  diverse: { id: string; name: string; caption: string; spentCents: number; budgetCents: number | null; surprise: boolean }[];
};

const row = { minHeight: 56, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12 };

export default function Lists() {
  return (
    <Screen<Data> path="purchases/lists">
      {(d) => (
        <>
          {d.me && d.partner ? <SpaceSwitcher me={d.me} partner={d.partner} /> : null}
          <PageHeader title="Listas" subtitle="O que comprar, separado do quanto gastar." back="/purchases" action={<HideValuesButton />} />
          <Muted style={{ marginTop: -12 }}>Depois da compra, cada lista se liga ao débito do banco.</Muted>

          <View style={{ gap: 10 }}>
            <SectionHeader title={<Txt size={16} weight="semibold">Mercado <Txt size={16} color={colors.mutedForeground}>planos fixos e semanais</Txt></Txt>} />
            {d.open.length || d.done.length ? (
              <ListGroup>
                {d.open.map((l) => (
                  <Press key={l.id} href={`/purchases/lists/${l.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                    <Flex style={{ gap: 2 }}>
                      <Txt size={15} weight="medium" numberOfLines={1}>{l.name}</Txt>
                      <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{l.caption}</Txt>
                    </Flex>
                    <Txt size={15} weight="medium" tabular>≈ {formatBRL(l.cents)}</Txt>
                  </Press>
                ))}
                {d.done.map((l) => (
                  <Press key={l.id} href={`/purchases/lists/${l.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                    <Flex style={{ gap: 2 }}>
                      <Txt size={15} weight="medium" color={colors.mutedForeground} numberOfLines={1}>{l.name}</Txt>
                      <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{l.caption}</Txt>
                    </Flex>
                    {l.cents ? <Txt size={15} tabular color={colors.mutedForeground}>{formatBRL(l.cents)}</Txt> : null}
                  </Press>
                ))}
              </ListGroup>
            ) : null}
            <Button variant="outline" href="/purchases/lists/new?tipo=mercado"><PlusIcon size={16} /><Txt size={15} weight="medium">Lista de mercado</Txt></Button>
          </View>

          <View style={{ gap: 10 }}>
            <SectionHeader title={<Txt size={16} weight="semibold">Diversas <Txt size={16} color={colors.mutedForeground}>enxoval, eventos, mudança</Txt></Txt>} />
            {d.diverse.length ? (
              <ListGroup>
                {d.diverse.map((l) => (
                  <Press key={l.id} href={`/purchases/lists/${l.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                    <Flex style={{ gap: 4 }}>
                      <Txt size={15} weight="medium" numberOfLines={1}>{l.name}</Txt>
                      <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{l.caption}</Txt>
                      {l.budgetCents ? <Txt size={13} color={colors.mutedForeground}>Gasto {formatBRL(l.spentCents)} de {formatBRL(l.budgetCents)}{l.surprise ? " · modo surpresa" : ""}</Txt> : null}
                    </Flex>
                    <ChevronRightIcon size={16} color={colors.mutedForeground} />
                  </Press>
                ))}
              </ListGroup>
            ) : null}
            <Button variant="outline" href="/purchases/lists/new?tipo=diversa"><PlusIcon size={16} /><Txt size={15} weight="medium">Lista diversa</Txt></Button>
          </View>
        </>
      )}
    </Screen>
  );
}
