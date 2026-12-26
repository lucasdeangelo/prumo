import { daysBetween } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { countdown, daysList, evenOut, guestCounts, hourLabel, KIND_ONE, planningDays, planningTotals, rangeShort, timeLabel, type PlanningTotals } from "@domain/planning";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { ArrangeArea } from "@/ui/arrange";
import { Avatar, SegmentBar } from "@/ui/finance";
import { CalendarIcon, CameraIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon, PeopleIcon, PinIcon } from "@/ui/icons";
import { Button, Flex, go, IconButton, Label, ListGroup, Press, Row, SectionHeader, TextLink, Txt } from "@/ui/kit";
import { cardBox, Cost, Cover, DayTile, doneText, EmptyBox, KindTag, PlanScreen, Strip, type Crew, type PlanData, type Planning, type Stop } from "@/ui/planning";
import { ChecklistRows, GroupChips, GroupedItems, listBox, newItem } from "@/ui/planning-rows";
import { ShareImageButton } from "@/ui/share-image";
import { colors, radius } from "@/ui/theme";

const SHOWN = 6;
const TO_PAY = "#7FB89C";

export default function PlanningPage() {
  return <PlanScreen>{(d) => <PlanningView d={d} />}</PlanScreen>;
}

function PlanningView({ d }: { d: PlanData }) {
  const { planning, crew, today } = d;
  const [picked, setPicked] = useState<string | null>(null);
  const totals = planningTotals(planning.items, planning.stops);
  const trip = planning.kind === "trip";
  const oneDay = planning.starts_on === planning.ends_on && planning.stops.every((s) => s.day === planning.starts_on);
  const nights = daysBetween(planning.starts_on, planning.ends_on);
  const photos = planning.files.filter((f) => f.kind === "photo").length;
  const group = trip && planning.items.some((i) => i.category === picked) ? picked : null;
  // What is still to do comes first, so the short list here is the useful part of it.
  const items = planning.items.filter((i) => !group || i.category === group).sort((a, b) => Number(Boolean(a.done_at)) - Number(Boolean(b.done_at)));
  const shown = items.slice(0, SHOWN);
  const base = `/plans/${planning.id}`;
  const doneCount = planning.items.filter((i) => i.done_at).length;
  const when = `${rangeShort(planning.starts_on, planning.ends_on)}${trip && nights > 0 ? ` · ${nights} ${nights === 1 ? "noite" : "noites"}` : planning.start_time ? ` · ${hourLabel(planning.start_time)}` : ""}`;
  const where = [planning.note, planning.place].filter(Boolean).join(" · ");
  const meta = (icon: React.ReactNode, text: string) => (
    <Row gap={8} align="flex-start"><View style={{ marginTop: 2 }}>{icon}</View><Txt size={13} color={colors.mutedForeground} style={{ flex: 1 }}>{text}</Txt></Row>
  );
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={{ marginLeft: -12 }}><IconButton label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace("/plans"))}><ChevronLeftIcon size={20} strokeWidth={1.8} /></IconButton></View>
        <KindTag center kind={planning.kind} text={`${KIND_ONE[planning.kind]} · ${planning.space === "nosso" ? "Nosso" : "Meu"}`} />
        <View style={{ marginRight: -12 }}><IconButton label="Editar planejamento" href={`${base}/edit`}><PencilIcon size={20} strokeWidth={1.8} /></IconButton></View>
      </Row>

      <View style={{ borderRadius: radius.lg, overflow: "hidden" }}>
        <Cover planning={planning} tall={trip} />
        <Press href={`${base}/photos`} style={{ position: "absolute", right: 8, bottom: 8, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, backgroundColor: "#ffffff", paddingHorizontal: 14 }}>
          <CameraIcon size={16} strokeWidth={1.8} />
          <Txt size={12} weight="medium">{photos === 0 ? "Adicionar fotos" : `${photos} ${photos === 1 ? "foto" : "fotos"}`}</Txt>
        </Press>
      </View>

      <View style={{ gap: 8 }}>
        <Txt size={24} weight="medium" lh={30} tracking={-0.48}>{planning.name}</Txt>
        <View style={{ gap: 4 }}>
          {where ? meta(<PinIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} />, where) : null}
          {meta(<CalendarIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} />, when)}
          {crew.length > 1 ? meta(<PeopleIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} />, crew.map((c) => c.person.name).join(" e ")) : null}
        </View>
        {planning.status === "done" ? <Txt size={13} weight="medium" color={colors.primary}>Concluído. Para mudar isso, abra Editar.</Txt> : null}
      </View>

      <BudgetCard d={d} totals={totals} />
      {oneDay && !trip ? <DayAgenda planning={planning} day={planning.starts_on} /> : <DaysSection planning={planning} />}

      <View style={{ gap: 8 }}>
        <SectionHeader title="Checklist" action={planning.items.length > 0 ? <Txt size={13} tabular color={colors.mutedForeground}>{doneCount} de {planning.items.length}</Txt> : undefined} />
        {trip ? <GroupChips planning={planning} active={group} onPick={setPicked} /> : null}
        {items.length === 0 ? (
          <EmptyBox>Nada no checklist ainda. Cada item pode ter prazo, valor, parcelas, links, fotos e quem cuida.</EmptyBox>
        ) : (
          <ArrangeArea of="items" planningId={planning.id}>
            {trip ? <View style={listBox}><ChecklistRows key={group ?? ""} planning={planning} items={shown} crew={crew} doneLast /></View> : <GroupedItems planning={planning} items={shown} crew={crew} doneLast />}
          </ArrangeArea>
        )}
        {planning.items.length > shown.length ? (
          <Press href={`${base}/checklist`} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}><Txt size={15} weight="medium" color={colors.primary}>Ver os {planning.items.length} itens</Txt></Press>
        ) : null}
      </View>

      <WhoPaid totals={totals} crew={crew} />

      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <ShareImageButton
            label="Compartilhar"
            title={planning.name}
            lines={[
              `${KIND_ONE[planning.kind]} · ${countdown(planning.starts_on, planning.ends_on, today)}`,
              when,
              ...(planning.place ? [planning.place] : []),
              ...(planning.items.length > 0 ? [`Checklist: ${doneCount} de ${planning.items.length} prontos`] : []),
            ]}
          />
        </View>
        <View style={{ flex: 1 }}><Button onPress={() => newItem(planning.id, group)}>Adicionar item</Button></View>
      </Row>
    </>
  );
}

const Legend = ({ color, label, cents }: { color: string; label: string; cents: number }) => (
  <Row gap={6}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /><Txt size={13} tabular color={colors.mutedForeground}>{label} {formatBRL(cents)}</Txt></Row>
);

/** Comprometido against the budget: paid, to pay, and what is still free. */
function BudgetCard({ d: { planning, goal, list }, totals }: { d: PlanData; totals: PlanningTotals }) {
  const budget = planning.budget_cents;
  const free = (budget ?? 0) - totals.committedCents;
  const covers = (cents: number) => goal !== null && cents > 0 && goal.savedCents >= cents;
  return (
    <View style={[cardBox, { gap: 12 }]}>
      <Row align="flex-start" style={{ justifyContent: "space-between" }}>
        <View style={{ flexShrink: 1 }}>
          <Label>Comprometido</Label>
          <Txt size={28} weight="medium" lh={35} tabular tracking={-0.84} style={{ marginTop: 4 }}>{formatBRL(totals.committedCents)}</Txt>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Label>Orçamento</Label>
          {budget ? <Txt size={17} weight="medium" tabular style={{ marginTop: 6 }}>{formatBRL(budget)}</Txt> : <TextLink href={`/plans/${planning.id}/edit`}>Definir</TextLink>}
        </View>
      </Row>
      <SegmentBar total={budget ?? Math.max(1, totals.committedCents)} label="Pago e a pagar em relação ao orçamento" segments={[{ value: totals.paidCents, color: colors.primary }, { value: totals.toPayCents, color: TO_PAY }]} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
        <Legend color={colors.primary} label="Pago" cents={totals.paidCents} />
        <Legend color={TO_PAY} label="A pagar" cents={totals.toPayCents} />
        {budget && free >= 0 ? <Legend color={colors.border} label="Livre" cents={free} /> : null}
      </View>
      {budget && free < 0 ? <Txt size={13} weight="medium" color={colors.danger}>Passou {formatBRL(-free)} do orçamento.</Txt> : null}
      {totals.hasEstimates ? <Txt size={13} color={colors.mutedForeground}>Inclui valores estimados (≈).</Txt> : null}
      {planning.kind === "trip" ? null : <GuestCounters planning={planning} />}
      {goal ? <Strip href={`/couple/goals/${goal.id}`} tone="goal">{`Meta ${goal.name} · ${formatBRL(goal.savedCents)} guardados${covers(totals.committedCents) ? ", já cobrem tudo" : covers(totals.paidCents) ? ", já cobrem o que foi pago" : ""}`}</Strip> : null}
      {list ? <Strip href={`/purchases/lists/${list.id}`} tone="list">{`Lista ligada: ${list.name} · ${list.toBuy === 0 ? "nada faltando" : `${list.toBuy} ${list.toBuy === 1 ? "item faltando" : "itens faltando"}`}`}</Strip> : null}
    </View>
  );
}

/** Guests, confirmed, silent and not coming: opens the guest list. */
function GuestCounters({ planning }: { planning: Planning }) {
  const counts = guestCounts(planning.guests);
  const cells: [string, number, string?][] = [["convidados", counts.total], ["confirmados", counts.yes, colors.success], ["sem resposta", counts.pending], ["não vêm", counts.no]];
  return (
    <Press href={`/plans/${planning.id}/guests`} style={{ borderRadius: 12, backgroundColor: colors.subtle }}>
      {counts.total === 0 ? (
        <Row style={{ minHeight: 48, justifyContent: "space-between", paddingHorizontal: 14 }}><Txt size={14}>Lista de convidados</Txt><Txt size={14} weight="medium" color={colors.primary}>Montar</Txt></Row>
      ) : (
        <Row gap={4} align="flex-start" style={{ paddingHorizontal: 8, paddingVertical: 10 }}>
          {cells.map(([label, value, tone]) => (
            <View key={label} style={{ flex: 1, alignItems: "center" }}>
              <Txt size={17} weight="medium" tabular color={tone}>{value}</Txt>
              <Txt size={11} lh={14} center color={colors.mutedForeground}>{label}</Txt>
            </View>
          ))}
        </Row>
      )}
    </Press>
  );
}

const stopsCost = (stops: Stop[]) => ({
  cents: stops.some((s) => s.cost_cents) ? stops.reduce((sum, s) => sum + (s.cost_cents ?? 0), 0) : null,
  estimated: stops.some((s) => s.cost_cents && s.estimated),
});

/** The days that have something planned, and which ones are still empty. */
function DaysSection({ planning }: { planning: Planning }) {
  const days = planningDays(planning.starts_on, planning.ends_on, planning.stops.map((s) => s.day));
  const infoOf = (day: string) => planning.days.find((x) => x.day === day);
  const filled = days.filter((day) => infoOf(day)?.title || planning.stops.some((s) => s.day === day));
  const empty = days.filter((day) => !filled.includes(day));
  return (
    <View style={{ gap: 6 }}>
      <SectionHeader title="Roteiros" action={<TextLink href={`/plans/${planning.id}/day/${empty[0] ?? days[0]}`}>{empty.length > 0 ? "Novo dia" : "Ver dias"}</TextLink>} />
      {filled.length > 0 ? (
        <ListGroup>
          {filled.map((day) => {
            const stops = planning.stops.filter((s) => s.day === day);
            const info = infoOf(day);
            const timed = stops.filter((s) => s.at_time).slice(0, 2).map((s) => `${(s.category ?? s.title).toLowerCase()} ${timeLabel(s.at_time)}`);
            const meta = [stops.length === 0 ? "sem paradas" : `${stops.length} ${stops.length === 1 ? "parada" : "paradas"}`, ...(info?.note ? [info.note] : timed)].join(" · ");
            const cost = stopsCost(stops);
            return (
              <Press key={day} href={`/plans/${planning.id}/day/${day}`} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }} pressedStyle={{ backgroundColor: colors.rowPress }}>
                <DayTile date={day} />
                <Flex>
                  <Txt size={15} weight="medium" numberOfLines={1}>{info?.title ?? stops[0]?.title}</Txt>
                  <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{meta}</Txt>
                </Flex>
                {cost.cents === null ? null : <Cost cents={cost.cents} estimated={cost.estimated} />}
                <ChevronRightIcon size={16} color={colors.mutedForeground} />
              </Press>
            );
          })}
        </ListGroup>
      ) : <EmptyBox>Monte cada dia com horários, endereços, links e custo. Comece por “Novo dia”.</EmptyBox>}
      {filled.length > 0 && empty.length > 0 ? <Txt size={13} color={colors.mutedForeground} style={{ paddingHorizontal: 4 }}>{empty.length} {empty.length === 1 ? "dia" : "dias"} ainda sem roteiro{empty.length <= 7 ? `: ${daysList(empty)}` : ""}.</Txt> : null}
    </View>
  );
}

/** The schedule of something that happens in one day: hours down the left. */
function DayAgenda({ planning, day }: { planning: Planning; day: string }) {
  const stops = planning.stops.filter((s) => s.day === day);
  const href = `/plans/${planning.id}/day/${day}`;
  return (
    <View style={{ gap: 6 }}>
      <SectionHeader title="Roteiro do dia" action={<TextLink href={href}>{stops.length > 0 ? "Editar" : "Montar"}</TextLink>} />
      {stops.length > 0 ? (
        <ListGroup>
          {stops.map((s) => {
            const detail = s.note ?? s.reservation ?? s.address ?? s.category;
            return (
              <Press key={s.id} onPress={() => go(href)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
                <Txt size={14} weight="medium" tabular style={{ width: 48 }}>{s.at_time ? hourLabel(s.at_time) : "—"}</Txt>
                <Flex>
                  <Txt size={15} weight="medium" lh={20} color={s.done_at ? colors.disabledText : colors.foreground} style={s.done_at ? doneText : undefined}>{s.title}</Txt>
                  {detail ? <Txt size={13} color={colors.mutedForeground} numberOfLines={2}>{detail}</Txt> : null}
                </Flex>
                {s.cost_cents ? <Cost cents={s.cost_cents} estimated={s.estimated} /> : null}
              </Press>
            );
          })}
        </ListGroup>
      ) : <EmptyBox>Ainda sem horários. Monte a ordem do dia, da arrumação ao fim.</EmptyBox>}
    </View>
  );
}

/** "Quem pagou", and the transfer that would leave both even. */
function WhoPaid({ totals, crew }: { totals: PlanningTotals; crew: Crew }) {
  if (crew.length < 2 || totals.paidCents === 0) return null;
  const even = evenOut(totals.paidBy, crew[0].userId, crew[1].userId);
  const name = (id: string) => crew.find((c) => c.userId === id)?.person.name ?? "";
  return (
    <View style={[cardBox, { gap: 12 }]}>
      <Txt size={16} weight="semibold">Quem pagou</Txt>
      {crew.map((c) => (
        <Row key={c.userId} gap={10}>
          <Avatar person={c.person} size={28} />
          <Txt size={15} style={{ flex: 1 }}>{c.person.name}</Txt>
          <Txt size={15} weight="medium" tabular>{formatBRL(totals.paidBy.get(c.userId) ?? 0)}</Txt>
        </Row>
      ))}
      <Row style={{ justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
        <Txt size={14} color={colors.mutedForeground}>{even ? "Para ficar 50/50" : "Já está 50/50"}</Txt>
        {even ? <Txt size={14} weight="medium" tabular style={{ flexShrink: 1 }}>{name(even.from)} → {name(even.to)} {formatBRL(even.cents)}</Txt> : null}
      </Row>
    </View>
  );
}
