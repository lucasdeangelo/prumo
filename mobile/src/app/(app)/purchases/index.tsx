import { formatBRL } from "@domain/money";
import { PLAN_KIND_LABEL, PLAN_KINDS, type PlanKind } from "@domain/purchases";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { useAction } from "@/lib/query";
import { SpaceSwitcher } from "@/ui/finance";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "@/ui/icons";
import { Button, Chip, Flex, FormMessage, HideValuesButton, IconButton, Input, Label, ListGroup, PageHeader, Press, Row, SectionHeader, TextLink, Txt } from "@/ui/kit";
import { DashedAdd, Progress } from "@/ui/purchases";
import { Screen } from "@/ui/screen";
import { colors, radius, type Person } from "@/ui/theme";

type Data = {
  space: "meu" | "nosso";
  me: Person | null;
  partner: Person | null;
  nosso: boolean;
  filter: PlanKind | null;
  monthName: string;
  planned: Record<PlanKind, number> & { total: number };
  boughtCents: number;
  counts: Record<PlanKind, number>;
  week: number;
  weeks: number;
  market: { id: string; name: string; count: number; estimateCents: number } | null;
  diverse: { id: string; name: string }[];
  big: { id: string; name: string; caption: string; priceMin: number | null; priceMax: number | null; priceCents: number | null; changeCents: number | null; savedCents: number; goalCents: number | null; ready: string | null; monthlyCents: number | null }[];
  fixed: { id: string; name: string; caption: string; paidCents: number; budgetCents: number; inDays: number | null }[];
  weekly: { id: string; name: string; weekCents: number; last: { label: string; cents: number; diffCents: number | null } | null; budgetCents: number }[];
  unforeseen: { id: string; name: string; caption: string; cents: number }[];
  reserve: { balanceCents: number; targetCents: number | null; monthlyCents: number | null; covers: boolean | null } | null;
};

const row = { minHeight: 56, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12 };

export default function Purchases() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  return (
    <Screen<Data> path={`purchases${tipo ? `?tipo=${encodeURIComponent(tipo)}` : ""}`}>
      {(d) => <PurchasesView d={d} />}
    </Screen>
  );
}

function PurchasesView({ d }: { d: Data }) {
  const show = (kind: PlanKind) => !d.filter || d.filter === kind;
  return (
    <>
      {d.me && d.partner ? <SpaceSwitcher me={d.me} partner={d.partner} /> : null}
      <PageHeader
        title="Planos de compra"
        subtitle={d.nosso ? `Do casal · ${d.me?.name} e ${d.partner?.name} veem e editam` : d.partner ? "Só você vê" : undefined}
        action={<Row gap={4}><HideValuesButton /><IconButton href="/purchases/new" label="Novo plano" tone="tint"><PlusIcon size={20} color={colors.primary} strokeWidth={1.8} /></IconButton></Row>}
      />
      <PasteLink />

      <View style={{ gap: 10 }}>
        <SectionHeader title="Listas" action={<TextLink href="/purchases/lists">Ver todas</TextLink>} />
        <ListGroup>
          <Press href={d.market ? `/purchases/lists/${d.market.id}` : "/purchases/lists/new?tipo=mercado"} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
            <Flex style={{ gap: 2 }}>
              <Txt size={15} weight="medium" numberOfLines={1}>{d.market ? d.market.name : "Lista do mercado"}</Txt>
              <Txt size={13} color={colors.mutedForeground}>{d.market ? `${d.market.count} ${d.market.count === 1 ? "item" : "itens"} · ≈ ${formatBRL(d.market.estimateCents)}` : "Criar a lista do mês"}</Txt>
            </Flex>
            <ChevronRightIcon size={16} color={colors.mutedForeground} />
          </Press>
          <Press href={d.diverse.length === 1 ? `/purchases/lists/${d.diverse[0].id}` : d.diverse.length ? "/purchases/lists" : "/purchases/lists/new?tipo=diversa"} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
            <Flex style={{ gap: 2 }}>
              <Txt size={15} weight="medium">Listas diversas</Txt>
              <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{d.diverse.length ? d.diverse.map((l) => l.name).join(", ") : "Enxoval, aniversário, mudança"}</Txt>
            </Flex>
            <ChevronRightIcon size={16} color={colors.mutedForeground} />
          </Press>
        </ListGroup>
      </View>

      <View style={{ gap: 16, borderRadius: radius.lg, backgroundColor: colors.primary, padding: 20 }}>
        <View style={{ gap: 6 }}>
          <Label color={colors.onPrimaryMuted}>Planejado para {d.monthName}</Label>
          <Txt size={40} weight="medium" color="#ffffff" tabular tracking={-1.2} lh={44} numberOfLines={1} adjustsFontSizeToFit>{formatBRL(d.planned.total)}</Txt>
        </View>
        <Row style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.2)", paddingTop: 14 }}>
          <Flex><Txt size={12} color={colors.onPrimaryMuted}>Já comprado</Txt><Txt size={15} weight="medium" color="#ffffff" tabular>{formatBRL(d.boughtCents)}</Txt></Flex>
          <Flex><Txt size={12} color={colors.onPrimaryMuted}>Ainda falta</Txt><Txt size={15} weight="medium" color="#ffffff" tabular>{formatBRL(Math.max(0, d.planned.total - d.boughtCents))}</Txt></Flex>
        </Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4, columnGap: 16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.2)", paddingTop: 12 }}>
          {PLAN_KINDS.map((kind) => (
            <Row key={kind} style={{ width: "46%", justifyContent: "space-between" }}>
              <Txt size={13} color={colors.onPrimaryMuted}>{PLAN_KIND_LABEL[kind]}</Txt>
              <Txt size={13} color="#ffffff" tabular>{formatBRL(d.planned[kind])}</Txt>
            </Row>
          ))}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        <Chip label="Todas" active={!d.filter} onPress={() => router.setParams({ tipo: "" })} />
        {PLAN_KINDS.map((k) => <Chip key={k} label={`${PLAN_KIND_LABEL[k]} · ${d.counts[k]}`} active={d.filter === k} onPress={() => router.setParams({ tipo: k })} />)}
        <View style={{ width: 12 }} />
      </ScrollView>

      {show("big") ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title={<Txt size={16} weight="semibold">Grandes <Txt size={16} color={colors.mutedForeground}>juntando aos poucos</Txt></Txt>} action={<TextLink href="/purchases/new?tipo=big">Novo</TextLink>} />
          {d.big.length ? (
            <ListGroup>
              {d.big.map((p) => (
                <Press key={p.id} href={`/purchases/${p.id}`} style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }} pressedStyle={{ backgroundColor: colors.rowPress }}>
                  <Row align="flex-start">
                    <Flex style={{ gap: 2 }}>
                      <Txt size={15} weight="medium" numberOfLines={1}>{p.name}</Txt>
                      <Txt size={13} color={colors.mutedForeground}>{p.caption}</Txt>
                    </Flex>
                    <View style={{ alignItems: "flex-end", gap: 2 }}>
                      <Txt size={15} weight="medium" tabular>{p.priceMin !== null && p.priceMax !== null ? `${formatBRL(p.priceMin)} a ${formatBRL(p.priceMax)}` : p.priceCents ? formatBRL(p.priceCents) : "—"}</Txt>
                      {p.changeCents ? <Txt size={12} tabular color={p.changeCents < 0 ? colors.primary : colors.mutedForeground}>{p.changeCents < 0 ? "▼" : "▲"} {formatBRL(Math.abs(p.changeCents))} em 30 dias</Txt> : null}
                    </View>
                  </Row>
                  {p.goalCents ? <Progress value={p.savedCents} total={p.goalCents} /> : null}
                  <Row style={{ justifyContent: "space-between" }}>
                    <Txt size={13} color={colors.mutedForeground}>Guardado {formatBRL(p.savedCents)}{p.goalCents ? ` de ${formatBRL(p.goalCents)}` : ""}</Txt>
                    <Txt size={13} color={colors.mutedForeground}>{p.ready ? `compra em ${p.ready}` : p.monthlyCents ? `${formatBRL(p.monthlyCents)}/mês` : ""}</Txt>
                  </Row>
                </Press>
              ))}
            </ListGroup>
          ) : (
            <DashedAdd text="Geladeira, fogão, viagem: junte aos poucos e compare preços." href="/purchases/new?tipo=big" />
          )}
        </View>
      ) : null}

      {show("fixed") ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title={<Txt size={16} weight="semibold">Fixas <Txt size={16} color={colors.mutedForeground}>todo mês · {formatBRL(d.planned.fixed)}</Txt></Txt>} action={<TextLink href="/purchases/new?tipo=fixed">Novo</TextLink>} />
          {d.fixed.length ? (
            <ListGroup>
              {d.fixed.map((p) => (
                <Press key={p.id} href={`/purchases/${p.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                  <Flex style={{ gap: 2 }}>
                    <Txt size={15} weight="medium" numberOfLines={1}>{p.name}</Txt>
                    <Txt size={13} color={colors.mutedForeground}>{[p.caption || null, p.paidCents ? `Comprado · ${formatBRL(p.paidCents)}` : null].filter(Boolean).join(" · ")}</Txt>
                  </Flex>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    <Txt size={15} weight="medium" tabular>{formatBRL(p.budgetCents)}</Txt>
                    {!p.paidCents && p.inDays !== null ? <Txt size={12} color={colors.mutedForeground}>{p.inDays === 0 ? "hoje" : `em ${p.inDays} ${p.inDays === 1 ? "dia" : "dias"}`}</Txt> : null}
                  </View>
                </Press>
              ))}
            </ListGroup>
          ) : (
            <DashedAdd text="A compra do mês, a farmácia, a ração: o que se repete todo mês." href="/purchases/new?tipo=fixed" />
          )}
        </View>
      ) : null}

      {show("weekly") ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title={<Txt size={16} weight="semibold">Semanais <Txt size={16} color={colors.mutedForeground}>semana {d.week} de {d.weeks}</Txt></Txt>} action={<TextLink href="/purchases/new?tipo=weekly">Novo</TextLink>} />
          {d.weekly.length ? (
            <ListGroup>
              {d.weekly.map((p) => (
                <Press key={p.id} href={`/purchases/${p.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                  <Flex style={{ gap: 2 }}>
                    <Txt size={15} weight="medium" numberOfLines={1}>{p.name}</Txt>
                    <Txt size={13} color={colors.mutedForeground}>
                      {p.last ? `${p.last.label}: ${formatBRL(p.last.cents)}${p.last.diffCents ? ` · ${formatBRL(Math.abs(p.last.diffCents))} ${p.last.diffCents > 0 ? "abaixo" : "acima"}` : ""}` : `Esta semana: ${formatBRL(p.weekCents)}`}
                    </Txt>
                  </Flex>
                  <Txt size={15} weight="medium" tabular>{formatBRL(p.budgetCents)}<Txt size={13} color={colors.mutedForeground}>/sem</Txt></Txt>
                </Press>
              ))}
            </ListGroup>
          ) : (
            <DashedAdd text="Feira, padaria, hortifruti: o que se compra toda semana." href="/purchases/new?tipo=weekly" />
          )}
        </View>
      ) : null}

      {show("unforeseen") ? (
        <View style={{ gap: 10 }}>
          <SectionHeader title={<Txt size={16} weight="semibold">Imprevistos <Txt size={16} color={colors.mutedForeground}>se acontecer</Txt></Txt>} action={<TextLink href="/purchases/new?tipo=unforeseen">Novo</TextLink>} />
          <ListGroup>
            <Press href="/purchases/reserve" style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }} pressedStyle={{ backgroundColor: colors.rowPress }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Txt size={15} weight="medium">Reserva para imprevistos</Txt>
                <Txt size={15} weight="medium" tabular>{formatBRL(d.reserve?.balanceCents ?? 0)}{d.reserve?.targetCents ? <Txt size={15} color={colors.mutedForeground}> de {formatBRL(d.reserve.targetCents)}</Txt> : null}</Txt>
              </Row>
              {d.reserve?.targetCents ? <Progress value={d.reserve.balanceCents} total={d.reserve.targetCents} /> : null}
              <Txt size={13} color={colors.mutedForeground}>
                {d.reserve
                  ? `${d.reserve.monthlyCents ? `${d.nosso ? "Vocês guardam" : "Você guarda"} ${formatBRL(d.reserve.monthlyCents)} por mês. ` : ""}${d.reserve.covers === null ? "" : d.reserve.covers ? "Dá para cobrir qualquer item abaixo hoje." : "Ainda não cobre todos os itens abaixo."}`
                  : "Defina quanto guardar para o que não dá para prever."}
              </Txt>
            </Press>
            {d.unforeseen.map((p) => (
              <Press key={p.id} href={`/purchases/${p.id}`} style={row} pressedStyle={{ backgroundColor: colors.rowPress }}>
                <Flex style={{ gap: 2 }}>
                  <Txt size={15} weight="medium" numberOfLines={1}>{p.name}</Txt>
                  <Txt size={13} color={colors.mutedForeground}>{p.caption}</Txt>
                </Flex>
                <Txt size={15} weight="medium" tabular>≈ {formatBRL(p.cents)}</Txt>
              </Press>
            ))}
          </ListGroup>
        </View>
      ) : null}
    </>
  );
}

/** "Cole o link de um produto": the server reads the page, then asks where to save it. */
function PasteLink() {
  const [url, setUrl] = useState("");
  const paste = useAction("pasteLink", { onRedirect: (to) => router.push(to as never) });
  return (
    <View style={{ gap: 8 }}>
      <Row gap={8}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Input value={url} onChangeText={setUrl} placeholder="Cole o link de um produto" keyboardType="url" autoCapitalize="none" autoCorrect={false} style={{ paddingLeft: 44 }} accessibilityLabel="Cole o link de um produto" />
          <View pointerEvents="none" style={{ position: "absolute", left: 14 }}><LinkIcon size={20} color={colors.mutedForeground} /></View>
        </View>
        <Button full={false} variant="outline" pending={paste.pending} pendingText="Lendo…" disabled={!url.trim()} onPress={() => paste.run({ url }).then(() => setUrl(""))}>Colar</Button>
      </Row>
      <FormMessage state={paste.state} />
    </View>
  );
}
