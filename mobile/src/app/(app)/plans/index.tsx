import { formatDayShort, formatMonthShort, monthOf } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { countdown, dueSoon, guestCounts, isPast, itemCost, KIND_MANY, KIND_ONE, PLANNING_KINDS, planningTotals, rangeLong, rangeShort, type PlanningKind } from "@domain/planning";
import { useState } from "react";
import { View } from "react-native";

import { SegmentBar, SpaceSwitcher } from "@/ui/finance";
import { PlusIcon } from "@/ui/icons";
import { Button, Flex, HideValuesButton, IconButton, Label, ListGroup, PageHeader, Press, Row, SectionHeader, Txt } from "@/ui/kit";
import { CheckTarget, Cost, Cover, coverPhoto, doneText, KIND_TINT, KindIcon, KindTag, openItem, Responsible, useDone, type Crew, type Item, type Payment, type Planning } from "@/ui/planning";
import { ChipStrip, PillChip } from "@/ui/planning-rows";
import { Screen } from "@/ui/screen";
import { colors, radius, type Person } from "@/ui/theme";

type Data = { space: "meu" | "nosso"; me: (Person & { userId: string }) | null; partner: (Person & { userId: string }) | null; today: string; plannings: Planning[]; goals: { id: string; name: string }[] };
type Filter = PlanningKind | "done" | null;

export default function Plans() {
  return <Screen<Data> path="plans">{(d) => <PlansView d={d} />}</Screen>;
}

/** Both in Nosso (the blue person first), only the owner in Meu. */
function crewOf({ me, partner, space }: Data): Crew {
  if (!me) return [];
  const pair = space === "nosso" && partner ? (me.color === "blue" ? [me, partner] : [partner, me]) : [me];
  return pair.map((p) => ({ userId: p.userId, person: p }));
}

function PlansView({ d }: { d: Data }) {
  const [picked, setPicked] = useState<Filter>(null);
  const { today, plannings } = d;
  const open = plannings.filter((p) => !isPast(p, today));
  const past = plannings.filter((p) => isPast(p, today)).reverse();
  const count = (filter: Filter) => (filter === "done" ? past : filter ? open.filter((p) => p.kind === filter) : open);
  // The last one of a kind may have gone while its filter was on.
  const filter = picked && count(picked).length === 0 ? null : picked;
  const shown = count(filter);
  const crew = crewOf(d);
  const week = open.flatMap((planning) => dueSoon(planning.items, today).map((entry) => ({ planning, ...entry }))).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const chips: { key: Filter; label: string }[] = [{ key: null, label: "Todos" }, ...PLANNING_KINDS.map((k) => ({ key: k, label: KIND_MANY[k] })), { key: "done", label: "Concluídos" }];
  return (
    <>
      {d.me && d.partner ? <SpaceSwitcher me={d.me} partner={d.partner} /> : null}
      <PageHeader
        title="Planejamentos"
        subtitle={d.space === "nosso" ? "Viagens, eventos e festas do casal" : "Suas viagens, eventos e festas"}
        action={<Row gap={4}><HideValuesButton /><IconButton href="/plans/new" label="Novo planejamento" tone="tint"><PlusIcon size={20} color={colors.primary} strokeWidth={1.8} /></IconButton></Row>}
      />

      {open[0] && filter !== "done" ? <NextUp planning={open[0]} today={today} /> : null}

      {plannings.length > 0 ? (
        <ChipStrip>
          {chips.filter((c) => c.key === null || count(c.key).length > 0).map((c) => <PillChip key={c.key ?? ""} label={`${c.label} · ${count(c.key).length}`} active={filter === c.key} onPress={() => setPicked(c.key)} />)}
        </ChipStrip>
      ) : null}

      {shown.length > 0 ? (
        <View style={{ gap: 12 }}>{shown.map((p) => <PlanningCard key={p.id} planning={p} crew={crew} goalName={d.goals.find((g) => g.id === p.goal_id)?.name} />)}</View>
      ) : (
        <View style={{ gap: 12, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.dashed, padding: 20 }}>
          <Txt size={15} weight="medium">{past.length > 0 ? "Nenhum planejamento em aberto" : "Nada planejado por aqui"}</Txt>
          <Txt size={14} color={colors.mutedForeground}>Junte roteiro, checklist, orçamento e quem pagou o quê de uma viagem, evento ou festa.</Txt>
          <Button href="/plans/new" full={false}>Novo planejamento</Button>
        </View>
      )}

      {week.length > 0 && filter !== "done" ? (
        <View style={{ gap: 6 }}>
          <SectionHeader title="Para esta semana" action={<Txt size={13} color={colors.mutedForeground}>de todos os planos</Txt>} />
          <ListGroup>
            {week.slice(0, 8).map(({ planning, item, payment, dueOn }) => <WeekRow key={`${item.id}${payment?.id ?? ""}`} planning={planning} item={item} payment={payment} dueOn={dueOn} late={dueOn < today} crew={crew} />)}
          </ListGroup>
          {week.length > 8 ? <Txt size={13} color={colors.mutedForeground} style={{ paddingHorizontal: 4 }}>e mais {week.length - 8} nos planejamentos.</Txt> : null}
        </View>
      ) : null}
    </>
  );
}

const progress = (planning: Planning) => ({ done: planning.items.filter((i) => i.done_at).length, total: planning.items.length });

function NextUp({ planning, today }: { planning: Planning; today: string }) {
  const totals = planningTotals(planning.items, planning.stops);
  const { done, total } = progress(planning);
  const pending = dueSoon(planning.items, today).length;
  const stats = [
    ["Checklist", `${done} de ${total}`],
    ["Já pago", formatBRL(totals.paidCents)],
    ["Pendente esta semana", pending === 0 ? "Nada" : `${pending} ${pending === 1 ? "item" : "itens"}`],
  ];
  return (
    <Press href={`/plans/${planning.id}`} style={{ borderRadius: radius.lg, backgroundColor: colors.primary, padding: 20 }} pressedStyle={{ backgroundColor: colors.primaryPress }}>
      <Label color={colors.onPrimaryMuted}>Próximo · {countdown(planning.starts_on, planning.ends_on, today)}</Label>
      <Txt size={24} weight="medium" lh={30} tracking={-0.48} color="#ffffff" style={{ marginTop: 6 }}>{planning.name}, {rangeLong(planning.starts_on, planning.ends_on)}</Txt>
      <Row gap={0} align="stretch" style={{ marginTop: 16 }}>
        {stats.map(([label, value], i) => (
          <View key={label} style={{ flex: 1, justifyContent: "space-between", gap: 4, paddingLeft: i > 0 ? 12 : 0, paddingRight: i < 2 ? 8 : 0, borderLeftWidth: i > 0 ? 1 : 0, borderLeftColor: "rgba(255,255,255,0.2)" }}>
            <Txt size={12} lh={15} color={colors.onPrimaryMuted}>{label}</Txt>
            <Txt size={15} weight="medium" tabular color="#ffffff">{value}</Txt>
          </View>
        ))}
      </Row>
    </Press>
  );
}

function PlanningCard({ planning, crew, goalName }: { planning: Planning; crew: Crew; goalName?: string }) {
  const totals = planningTotals(planning.items, planning.stops);
  const { done, total } = progress(planning);
  const guests = guestCounts(planning.guests).total;
  const days = new Set(planning.stops.map((s) => s.day)).size;
  const trip = planning.kind === "trip";
  // An event is the compact card: a calendar tile instead of the cover.
  const compact = planning.kind === "event" && !coverPhoto(planning);
  const meta = [
    compact ? KIND_ONE.event : null,
    rangeShort(planning.starts_on, planning.ends_on),
    trip ? null : planning.place,
    trip ? null : planning.note,
    trip && days > 0 ? `${days} ${days === 1 ? "roteiro" : "roteiros"}` : null,
    guests > 0 ? `${guests} ${guests === 1 ? "convidado" : "convidados"}` : null,
    goalName ? `meta ${goalName}` : null,
  ].filter(Boolean).join(" · ");
  const title = trip && planning.place && !planning.name.toLowerCase().includes(planning.place.toLowerCase()) ? `${planning.name} · ${planning.place}` : planning.name;
  const over = planning.budget_cents !== null && totals.committedCents > planning.budget_cents;
  const text = (
    <Flex>
      <Txt size={16} weight="medium" lh={22}>{title}</Txt>
      <Txt size={13} color={colors.mutedForeground}>{meta}</Txt>
    </Flex>
  );
  return (
    <Press href={`/plans/${planning.id}`} style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" }} pressedStyle={{ borderColor: "#c9ccc6" }}>
      {compact ? null : <Cover planning={planning} />}
      <View style={{ gap: 12, padding: 16 }}>
        <Row style={{ justifyContent: "space-between" }}>
          {compact ? (
            <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: KIND_TINT.event.bg }}>
              <Txt size={11} lh={13} color={KIND_TINT.event.fg}>{formatMonthShort(monthOf(planning.starts_on)).slice(0, 3).toLowerCase()}</Txt>
              <Txt size={16} lh={19} weight="medium" tabular color={KIND_TINT.event.fg}>{Number(planning.starts_on.slice(8, 10))}</Txt>
            </View>
          ) : <KindTag kind={planning.kind} />}
          {compact ? text : null}
          <Responsible crew={crew} id={null} />
        </Row>
        {compact ? null : <Row>{text}</Row>}
        <SegmentBar total={planning.budget_cents ?? Math.max(1, totals.committedCents)} label="Comprometido" segments={[{ value: totals.committedCents, color: over ? colors.danger : colors.primary }]} />
        <Row style={{ justifyContent: "space-between" }}>
          <Txt size={13} tabular color={colors.mutedForeground} style={{ flexShrink: 1 }}>{formatBRL(totals.committedCents)}{planning.budget_cents ? ` de ${formatBRL(planning.budget_cents)}` : ""}</Txt>
          <Txt size={13} tabular color={colors.mutedForeground}>{total > 0 ? `${done} de ${total} itens` : "sem checklist"}</Txt>
        </Row>
      </View>
    </Press>
  );
}

function WeekRow({ planning, item, payment, dueOn, late, crew }: { planning: Planning; item: Item; payment: Payment | null; dueOn: string; late: boolean; crew: Crew }) {
  const { done, toggle } = useDone("item", item.id, false);
  const cost = payment ? { cents: payment.amount_cents, estimated: false } : itemCost(item);
  const quotes = item.quotes.length;
  return (
    <Row gap={0} style={{ paddingLeft: 6, paddingRight: 16, paddingVertical: 8 }}>
      {/* An instalment is paid on its item, where who paid is recorded. */}
      {payment ? <View style={{ width: 44, alignItems: "center" }}><KindIcon kind={planning.kind} size={20} color={colors.mutedForeground} /></View> : <CheckTarget done={done} label={`Marcar como feito: ${item.title}`} onPress={toggle} />}
      <Press onPress={() => openItem(planning.id, item.id)} style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Flex>
          <Txt size={15} weight="medium" lh={20} style={done ? doneText : undefined}>{payment ? `Pagar ${payment.label} · ${item.title}` : item.title}</Txt>
          <Txt size={13} color={colors.mutedForeground}>
            <Txt size={13} color={late ? colors.danger : colors.mutedForeground}>{late ? "venceu" : payment ? "vence" : "até"} {formatDayShort(dueOn)}</Txt> · {planning.name}{!payment && quotes > 0 ? ` · ${quotes} ${quotes === 1 ? "orçamento" : "orçamentos"}` : ""}
          </Txt>
        </Flex>
        {cost.cents === null ? null : <Cost cents={cost.cents} estimated={cost.estimated} />}
      </Press>
      {crew.length > 1 ? <View style={{ marginLeft: 8 }}><Responsible crew={crew} id={item.responsible_id} size={20} /></View> : null}
    </Row>
  );
}
