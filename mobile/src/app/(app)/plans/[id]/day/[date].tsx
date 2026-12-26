import { addDays, formatDayLabel } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { durationLabel, mapRouteUrl, mapSearchUrl, planningDays, timeLabel } from "@domain/planning";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, LinkIcon, PlusIcon, RouteIcon } from "@/ui/icons";
import { Button, DateInput, FormMessage, IconButton, Press, Row, Txt } from "@/ui/kit";
import { AddressBox, CheckTarget, Cost, DayTile, doneText, EmptyBox, KIND_TINT, KindTag, Photo, PlanScreen, RouteSketch, useDone, type PlanData, type Planning, type Stop } from "@/ui/planning";
import { AddRow } from "@/ui/planning-files";
import { DayForm } from "@/ui/planning-forms";
import { ChipStrip } from "@/ui/planning-rows";
import { openUrl } from "@/ui/purchases";
import { colors, radius } from "@/ui/theme";

export default function PlanningDay() {
  const { date } = useLocalSearchParams<{ date: string }>();
  return <PlanScreen keyboard gap={16}>{(d) => <DayView d={d} date={date} />}</PlanScreen>;
}

function DayView({ d: { planning }, date }: { d: PlanData; date: string }) {
  const days = planningDays(planning.starts_on, planning.ends_on, [...planning.stops.map((s) => s.day), date]);
  const stops = planning.stops.filter((s) => s.day === date);
  const info = planning.days.find((x) => x.day === date);
  const costed = stops.filter((s) => s.cost_cents);
  const cents = costed.reduce((sum, s) => sum + s.cost_cents!, 0);
  const addresses = stops.flatMap((s) => (s.address ? [s.address] : []));
  const route = mapRouteUrl(addresses) ?? (addresses[0] ? mapSearchUrl(addresses[0]) : null);
  const base = `/plans/${planning.id}`;
  const noun = { trip: "da viagem", event: "do evento", party: "da festa" }[planning.kind];
  const times = stops.flatMap((s) => (s.at_time ? [timeLabel(s.at_time)] : []));
  const meta = [
    stops.length > 0 ? `${stops.length} ${stops.length === 1 ? "parada" : "paradas"}` : "Sem paradas ainda",
    info?.note,
    times.length > 1 ? `${times[0]} às ${times[times.length - 1]}` : times[0],
    costed.length > 0 ? `${costed.some((s) => s.estimated) ? "≈ " : ""}${formatBRL(cents)}` : null,
  ].filter(Boolean).join(" · ");
  // Another day of the same planning replaces this one, so "back" still leaves the schedule.
  const openDay = (day: string) => router.setParams({ date: day });
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={{ marginLeft: -12 }}><IconButton label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace(base as never))}><ChevronLeftIcon size={20} strokeWidth={1.8} /></IconButton></View>
        <KindTag center kind={planning.kind} text={`Roteiro · ${planning.name}`} icon={<RouteIcon size={12} color={KIND_TINT[planning.kind].fg} strokeWidth={1.8} />} />
        <View style={{ width: 32 }} />
      </Row>

      {days.length > 1 ? (
        <ChipStrip>
          {days.map((day) => <Press key={day} label={formatDayLabel(day)} onPress={() => openDay(day)}><DayTile date={day} active={day === date} size={58} outlined /></Press>)}
        </ChipStrip>
      ) : null}

      <View style={{ gap: 4 }}>
        <Txt size={24} weight="medium" lh={30} tracking={-0.48}>{info?.title ?? formatDayLabel(date)}</Txt>
        <Txt size={13} tabular color={colors.mutedForeground}>{meta}</Txt>
      </View>

      {route ? (
        <Press onPress={() => openUrl(route)} style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" }}>
          <RouteSketch stops={addresses.length} />
          <Row style={{ minHeight: 44, justifyContent: "space-between", paddingHorizontal: 14 }}>
            <Txt size={13} weight="medium" color={colors.primary}>{addresses.length > 1 ? "Abrir rota no mapa" : "Abrir no mapa"}</Txt>
            <ChevronRightIcon size={16} color={colors.primary} strokeWidth={1.8} />
          </Row>
        </Press>
      ) : null}

      {stops.length > 0 ? (
        <View style={{ gap: 12 }}>
          <View style={{ position: "absolute", left: 8, top: 24, bottom: 24, width: 2, backgroundColor: colors.border }} />
          {stops.map((s) => <StopCard key={s.id} planning={planning} stop={s} />)}
        </View>
      ) : <EmptyBox>Nada marcado para {formatDayLabel(date)}. Comece por um horário e um lugar.</EmptyBox>}

      <Button variant={stops.length > 0 ? "outline" : "default"} href={`${base}/stops/new?dia=${date}`}>Adicionar parada</Button>
      <AddRow label={info?.title || info?.note ? "Editar título do dia" : "Dar um título ao dia"}>
        <DayForm key={date} planningId={planning.id} day={date} title={info?.title ?? null} note={info?.note ?? null} />
      </AddRow>
      <AddRow label="Ir para outra data"><OtherDate key={date} date={date} planning={planning} onOpen={openDay} /></AddRow>
      <Txt size={12} center color={colors.mutedForeground}>Cada parada pode ter horário, endereço, links, fotos e custo. O custo entra no orçamento {noun}.</Txt>
    </>
  );
}

function OtherDate({ date, planning, onOpen }: { date: string; planning: Planning; onOpen: (day: string) => void }) {
  const [day, setDay] = useState(date);
  // The same reach the server accepts when saving a stop.
  const far = day < addDays(planning.starts_on, -30) || day > addDays(planning.ends_on, 30);
  return (
    <View style={{ gap: 12 }}>
      <DateInput value={day} onChange={setDay} label="Data" />
      <FormMessage state={far ? { error: "Escolha até 30 dias antes ou depois do planejamento." } : null} />
      <Button variant="secondary" disabled={far} onPress={() => onOpen(day)}>Abrir</Button>
    </View>
  );
}

function StopCard({ planning, stop }: { planning: Planning; stop: Stop }) {
  const { done, toggle } = useDone("stop", stop.id, Boolean(stop.done_at));
  const links = planning.links.filter((l) => l.stop_id === stop.id);
  const photos = planning.files.filter((f) => f.stop_id === stop.id && f.kind === "photo");
  // A stop somebody still has to choose: no address, link, note, cost or booking.
  const open = !done && !stop.address && !stop.note && !stop.tip && !stop.reservation && !stop.cost_cents && links.length === 0;
  const href = `/plans/${planning.id}/stops/${stop.id}`;
  const kind = [stop.category, stop.duration_min ? durationLabel(stop.duration_min) : null].filter(Boolean).join(" · ") || (open ? "Sem plano ainda" : "");
  return (
    <View style={{ paddingLeft: 28 }}>
      <View style={{ position: "absolute", left: 3, top: 20, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderStyle: open ? "dashed" : "solid", borderColor: open ? "#9aa096" : colors.primary, backgroundColor: done ? colors.primary : colors.card }} />
      <View style={{ gap: 8, borderRadius: radius.lg, borderWidth: 1, borderStyle: open ? "dashed" : "solid", borderColor: open ? "#c9ccc6" : colors.border, backgroundColor: colors.card, padding: 14 }}>
        <Row gap={4}>
          <CheckTarget done={done} label={done ? `Desmarcar: ${stop.title}` : `Marcar como feito: ${stop.title}`} onPress={toggle} style={{ margin: -10, marginRight: 0 }} />
          <Row gap={8} style={{ flex: 1, flexWrap: "wrap" }}>
            {stop.at_time ? <Txt size={13} weight="medium" tabular>{timeLabel(stop.at_time)}</Txt> : null}
            <Txt size={12} color={colors.mutedForeground}>{kind}</Txt>
          </Row>
          {stop.cost_cents ? <Cost cents={stop.cost_cents} estimated={stop.estimated} size={13} /> : null}
        </Row>
        <Press href={href} style={{ minHeight: 36, justifyContent: "center" }}><Txt size={16} weight="medium" lh={22} color={done ? colors.disabledText : colors.foreground} style={done ? doneText : undefined}>{stop.title}</Txt></Press>
        {stop.address ? <AddressBox address={stop.address} /> : null}
        {photos.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {photos.map((f) => <Photo key={f.id} file={f} style={{ width: 72, height: 54, borderRadius: 10 }} />)}
          </ScrollView>
        ) : null}
        {stop.reservation ? (
          <Row gap={4} style={{ alignSelf: "flex-start", borderRadius: radius.full, backgroundColor: "#e4f0e9", paddingHorizontal: 10, paddingVertical: 4 }}>
            <CheckIcon size={12} color="#1f5a3d" strokeWidth={2.4} /><Txt size={11} weight="medium" color="#1f5a3d" style={{ flexShrink: 1 }}>{stop.reservation}</Txt>
          </Row>
        ) : null}
        {stop.note ? <Txt size={12} color={colors.mutedForeground}>{stop.note}</Txt> : null}
        {stop.tip ? <Txt size={12} color={colors.warning}>{stop.tip}</Txt> : null}
        {links.map((l) => (
          <Press key={l.id} onPress={() => openUrl(l.url)} style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <LinkIcon size={16} color={colors.primary} strokeWidth={1.8} /><Txt size={13} weight="medium" color={colors.primary} numberOfLines={1} style={{ flex: 1 }}>{l.title}</Txt>
          </Press>
        ))}
        {open ? (
          <Press href={href} style={{ alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, borderWidth: 1, borderStyle: "dashed", borderColor: "#c9ccc6", paddingHorizontal: 14 }}>
            <PlusIcon size={16} strokeWidth={1.8} /><Txt size={13} weight="medium">Colar link de um lugar</Txt>
          </Press>
        ) : null}
      </View>
    </View>
  );
}
