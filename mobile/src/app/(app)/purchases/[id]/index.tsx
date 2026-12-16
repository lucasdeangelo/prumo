import { formatDayShort } from "@domain/dates";
import { formatBRL } from "@domain/money";
import type { PlanKind } from "@domain/purchases";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";

import { useAction } from "@/lib/query";
import { PlusIcon, SlidersIcon } from "@/ui/icons";
import { Button, Card, Flex, HideValuesButton, IconButton, ListGroup, Muted, PageHeader, Press, Row, SectionHeader, TextLink, Txt } from "@/ui/kit";
import { SavingForm } from "@/ui/purchase-forms";
import { DashedAdd, DashedNote, LinkRow, PriceLine, type LinkView } from "@/ui/purchases";
import { Screen } from "@/ui/screen";
import { colors, PERSON_BG, radius, type Person } from "@/ui/theme";

type Data = {
  id: string;
  name: string;
  subtitle: string;
  kind: PlanKind;
  mode: "product" | "type";
  ours: boolean;
  active: boolean;
  shopping: boolean;
  links: LinkView[];
  cheapestId: string | null;
  chosenId: string | null;
  ceilingCents: number | null;
  requirements: string[];
  alertCents: number | null;
  product: { changeCents: number | null; checkedAgo: string | null; series: { date: string; label: string; cents: number }[] } | null;
  range: { min: number; max: number; count: number; fits: number } | null;
  saving: { goalCents: number; savedCents: number; monthlyCents: number | null; ready: string | null; people: (Person & { cents: number })[] } | null;
  routine: {
    caption: string;
    per: string;
    budgetCents: number;
    spentCents: number;
    diffCents: number | null;
    charges: { id: string; merchant: string; date: string; cents: number; withList: boolean; mine: boolean }[];
    candidates: { id: string; merchant: string; date: string; cents: number }[];
    eachOwn: boolean;
  } | null;
};

export default function Plan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen<Data> path={`purchases/${id}`} fallbackBack="/purchases">
      {(d) => <PlanView d={d} />}
    </Screen>
  );
}

function PlanView({ d }: { d: Data }) {
  const status = useAction("planStatus");
  return (
    <>
      <PageHeader title={d.name} subtitle={d.subtitle} back="/purchases" action={<Row gap={4}><HideValuesButton /><IconButton href={`/purchases/${d.id}/edit`} label="Editar plano"><SlidersIcon size={20} /></IconButton></Row>} />
      {d.shopping && d.product ? <ProductView d={d} /> : null}
      {d.shopping && d.mode === "type" ? <TypeView d={d} /> : null}
      {d.saving ? <SavingView d={d} saving={d.saving} /> : null}
      {d.routine ? <RoutineView d={d} r={d.routine} /> : null}

      {d.active ? (
        <Row gap={8}>
          <Button style={{ flex: 1 }} variant="outline" href={`/purchases/${d.id}/edit`}>Editar plano</Button>
          <Button style={{ flex: 1 }} variant={d.shopping ? "default" : "outline"} pending={status.pending} pendingText="…" onPress={() => status.run({ id: d.id, status: d.shopping ? "bought" : "archived" })}>{d.shopping ? "Já compramos" : "Arquivar plano"}</Button>
        </Row>
      ) : (
        <Button variant="outline" pending={status.pending} onPress={() => status.run({ id: d.id, status: "active" })}>Reabrir plano</Button>
      )}
    </>
  );
}

function ProductView({ d }: { d: Data }) {
  const p = d.product!;
  const hero = d.links.find((l) => l.id === d.cheapestId) ?? d.links[0] ?? null;
  const [width, setWidth] = useState(0);
  return (
    <>
      {hero ? (
        <Card style={{ gap: 10 }}>
          {hero.imageUrl ? <Image source={{ uri: hero.imageUrl }} accessibilityIgnoresInvertColors style={{ height: 200, borderRadius: radius.md }} resizeMode="contain" /> : null}
          <Txt size={13} color={colors.mutedForeground}>{hero.store}</Txt>
          <Txt size={18} weight="medium" lh={24}>{hero.title}</Txt>
          {hero.priceCents ? (
            <Row gap={12} align="flex-end" style={{ flexWrap: "wrap" }}>
              <Txt size={32} weight="medium" tabular tracking={-0.6} lh={38}>{formatBRL(hero.priceCents)}</Txt>
              {p.changeCents ? <Txt size={14} tabular color={p.changeCents < 0 ? colors.primary : colors.mutedForeground} style={{ marginBottom: 4 }}>{p.changeCents < 0 ? "▼" : "▲"} {formatBRL(Math.abs(p.changeCents))} em 30 dias</Txt> : null}
            </Row>
          ) : null}
          <Txt size={13} color={colors.mutedForeground}>{d.links.length > 1 ? `Menor preço entre ${d.links.length} links` : "1 link salvo"}{p.checkedAgo ? ` · atualizado ${p.checkedAgo}` : ""}</Txt>
        </Card>
      ) : (
        <DashedAdd text="Salve o link do produto para acompanhar o preço." href={`/purchases/link?plano=${d.id}`} />
      )}

      {d.links.length ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title="Onde comprar mesmo produto" />
          <ListGroup>{d.links.map((l) => <LinkRow key={l.id} link={l} cheapestId={d.cheapestId} />)}</ListGroup>
          <AddLink planId={d.id} label="Adicionar outro link deste produto" />
        </View>
      ) : null}

      {p.series.length >= 2 ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title="Preço nos últimos 90 dias" action={<Txt size={13} color={colors.mutedForeground}>menor: {formatBRL(Math.min(...p.series.map((s) => s.cents)))}</Txt>} />
          <Card style={{ padding: 16 }}>
            <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>{width ? <PriceLine series={p.series} width={width} /> : null}</View>
          </Card>
        </View>
      ) : null}

      <Press href={`/purchases/${d.id}/edit`} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 16, paddingVertical: 12 }}>
        <Flex><Txt size={15}>{d.alertCents ? `Avisar abaixo de ${formatBRL(d.alertCents)}` : "Avisar quando o preço cair"}</Txt></Flex>
        <Txt size={13} color={colors.mutedForeground}>{d.alertCents ? (d.ours ? "Avisamos os dois" : "Pelo WhatsApp") : "Definir"}</Txt>
      </Press>
    </>
  );
}

function TypeView({ d }: { d: Data }) {
  const choose = useAction("chooseLink");
  const chosen = d.links.find((l) => l.id === d.chosenId) ?? null;
  const best = d.links.find((l) => l.id === d.cheapestId) ?? null;
  const range = d.range;
  const ceiling = d.ceilingCents;
  const pos = (v: number) => (range && range.max > range.min ? ((v - range.min) / (range.max - range.min)) * 100 : 50);
  return (
    <>
      <Muted>{chosen ? `Modelo escolhido: ${chosen.title}. Os outros links ficam salvos como alternativas.` : "Ainda sem modelo escolhido. Salvem opções e comparem aqui."}</Muted>

      {range ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title={`Faixa de preço · ${range.count} ${range.count === 1 ? "modelo" : "modelos"}`} />
          <Card style={{ gap: 12, padding: 16 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.secondary, marginHorizontal: 6 }}>
              {d.links.filter((l) => l.priceCents).map((l) => (
                <View key={l.id} style={{ position: "absolute", top: -2, left: `${pos(l.priceCents!)}%`, marginLeft: -6, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.card, backgroundColor: colors.primary }} />
              ))}
              {ceiling && ceiling >= range.min && ceiling <= range.max ? <View style={{ position: "absolute", top: -4, left: `${pos(ceiling)}%`, width: 2, height: 16, backgroundColor: colors.foreground }} /> : null}
            </View>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt size={13} weight="medium" tabular>{formatBRL(range.min)}</Txt>
              {ceiling ? <Txt size={13} color={colors.mutedForeground}>teto: {formatBRL(ceiling)}</Txt> : null}
              <Txt size={13} weight="medium" tabular>{formatBRL(range.max)}</Txt>
            </Row>
            {ceiling ? <Txt size={13} color={colors.mutedForeground}>{range.fits} dos {range.count} modelos cabem no teto que {d.active ? "vocês definiram" : "foi definido"}.</Txt> : null}
          </Card>
        </View>
      ) : null}

      {d.requirements.length ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title="O que precisa ter" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {d.requirements.map((r) => (
              <View key={r} style={{ borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6 }}><Txt size={14}>{r}</Txt></View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionHeader title="Modelos salvos" />
        {d.links.length ? (
          <ListGroup>{d.links.map((l) => <LinkRow key={l.id} link={l} cheapestId={d.cheapestId} ceiling={ceiling} asModel />)}</ListGroup>
        ) : (
          <DashedAdd text="Salve o link de cada modelo que vocês estão considerando." href={`/purchases/link?plano=${d.id}`} />
        )}
        {d.links.length ? <AddLink planId={d.id} label="Adicionar link de outro modelo" /> : null}
      </View>

      {d.active && best?.priceCents && best.id !== d.chosenId ? (
        <View style={{ gap: 6 }}>
          <Button pending={choose.pending} onPress={() => choose.run({ planId: d.id, linkId: best.id })}>{`Escolher o modelo de ${formatBRL(best.priceCents)}`}</Button>
          <Muted size={13} center>Os outros links ficam salvos como alternativas.</Muted>
        </View>
      ) : null}
    </>
  );
}

function SavingView({ d, saving: s }: { d: Data; saving: NonNullable<Data["saving"]> }) {
  const pct = Math.min(100, Math.round((s.savedCents / s.goalCents) * 100));
  return (
    <View style={{ gap: 10 }}>
      <SectionHeader title="Juntando para comprar" action={<Txt size={14} weight="medium" tabular>{pct}%</Txt>} />
      <Card style={{ gap: 12, padding: 16 }}>
        <View accessible accessibilityLabel={`Guardado ${formatBRL(s.savedCents)} de ${formatBRL(s.goalCents)}`} style={{ height: 8, borderRadius: 4, backgroundColor: colors.muted, overflow: "hidden", flexDirection: "row" }}>
          {d.ours && s.people.length
            ? s.people.map((p) => (p.cents > 0 ? <View key={p.name} style={{ width: `${Math.min(100, (p.cents / s.goalCents) * 100)}%`, backgroundColor: PERSON_BG[p.color] }} /> : null))
            : <View style={{ width: `${pct}%`, backgroundColor: colors.primary }} />}
        </View>
        <Row style={{ flexWrap: "wrap" }}>
          {d.ours ? s.people.map((p) => (
            <Row key={p.name} gap={6}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: PERSON_BG[p.color] }} />
              <Txt size={13} color={colors.mutedForeground}>{p.name} <Txt size={13} tabular>{formatBRL(p.cents)}</Txt></Txt>
            </Row>
          )) : null}
          <View style={{ flex: 1 }} />
          <Txt size={15} weight="medium" tabular>{formatBRL(s.savedCents)}</Txt>
        </Row>
        <Txt size={14} color={colors.mutedForeground}>
          {s.savedCents >= s.goalCents
            ? "O valor já está guardado. Dá para comprar à vista."
            : `Faltam ${formatBRL(s.goalCents - s.savedCents)}.${s.monthlyCents && s.ready ? ` Guardando ${formatBRL(s.monthlyCents)} por mês, dá para comprar à vista em ${s.ready}.` : ""}`}
        </Txt>
        {d.active ? <SavingForm planId={d.id} /> : null}
      </Card>
    </View>
  );
}

function RoutineView({ d, r }: { d: Data; r: NonNullable<Data["routine"]> }) {
  const link = useAction("linkCharge");
  const unlink = useAction("unlinkCharge");
  return (
    <>
      <Card style={{ gap: 4, padding: 16 }}>
        <Txt size={13} color={colors.mutedForeground}>{r.caption}</Txt>
        <Row gap={8} align="flex-end">
          <Txt size={32} weight="medium" tabular tracking={-0.6} lh={38}>{formatBRL(r.budgetCents)}</Txt>
          <Txt size={14} color={colors.mutedForeground} style={{ marginBottom: 4 }}>{r.per}</Txt>
        </Row>
        <Txt size={14} color={colors.mutedForeground}>Neste mês: <Txt size={14} weight="medium" tabular>{formatBRL(r.spentCents)}</Txt>{r.diffCents ? ` · ${formatBRL(Math.abs(r.diffCents))} ${r.diffCents >= 0 ? "abaixo" : "acima"}` : ""}</Txt>
      </Card>

      <View style={{ gap: 10 }}>
        <SectionHeader title="Débitos ligados" action={<TextLink href="/purchases/lists">Listas</TextLink>} />
        {r.charges.length ? (
          <ListGroup>
            {r.charges.map((c) => (
              <Row key={c.id} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Flex style={{ gap: 2 }}>
                  <Txt size={15} weight="medium" numberOfLines={1}>{c.merchant}</Txt>
                  <Txt size={13} color={colors.mutedForeground}>{formatDayShort(c.date)}{c.withList ? " · com lista" : ""}</Txt>
                </Flex>
                <Txt size={15} weight="medium" tabular>− {formatBRL(c.cents)}</Txt>
                {c.mine ? <Button full={false} size="sm" variant="ghost" pending={unlink.pending} pendingText="…" onPress={() => unlink.run({ id: c.id })}>Desligar</Button> : null}
              </Row>
            ))}
          </ListGroup>
        ) : (
          <DashedNote>Quando a compra cair no banco, ligue o débito aqui para acompanhar o plano.</DashedNote>
        )}
      </View>

      {r.candidates.length ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title="Parece a compra deste plano?" />
          <ListGroup>
            {r.candidates.map((c) => (
              <Row key={c.id} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Flex style={{ gap: 2 }}>
                  <Txt size={15} weight="medium" numberOfLines={1}>{c.merchant}</Txt>
                  <Txt size={13} color={colors.mutedForeground}>{formatDayShort(c.date)}</Txt>
                </Flex>
                <Txt size={15} weight="medium" tabular>− {formatBRL(c.cents)}</Txt>
                <Button full={false} size="sm" variant="outline" pending={link.pending} pendingText="…" onPress={() => link.run({ planId: d.id, transactionId: c.id })}>É este</Button>
              </Row>
            ))}
          </ListGroup>
          <Muted size={13}>Mostramos só os seus débitos.{r.eachOwn ? " Cada um liga os próprios débitos." : ""}</Muted>
        </View>
      ) : null}

      {d.links.length ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title="Links" />
          <ListGroup>{d.links.map((l) => <LinkRow key={l.id} link={l} cheapestId={d.cheapestId} />)}</ListGroup>
        </View>
      ) : null}
      <AddLink planId={d.id} label="Adicionar link" />
    </>
  );
}

function AddLink({ planId, label }: { planId: string; label: string }) {
  return (
    <Press href={`/purchases/link?plano=${planId}`} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
      <PlusIcon size={16} color={colors.primary} />
      <Txt size={14} weight="medium" color={colors.primary}>{label}</Txt>
    </Press>
  );
}
