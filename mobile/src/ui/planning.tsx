// Planejamentos: data shapes and the pieces shared by its screens (components/app/planning-*.tsx on the web).
import { formatBRL } from "@domain/money";
import { KIND_ONE, mapSearchUrl, weekday, type PlanningKind } from "@domain/planning";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Modal, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";

import { config } from "@/lib/config";
import { useTaps } from "@/lib/query";
import { useSession } from "@/lib/session";

import { Avatar, CoupleAvatars } from "./finance";
import { CalendarIcon, CheckIcon, ChevronRightIcon, PartyIcon, PinIcon, PlaneIcon, XIcon } from "./icons";
import { go, Press, Row, Txt } from "./kit";
import { openUrl } from "./purchases";
import { Screen } from "./screen";
import { colors, radius, type Person } from "./theme";

export type Quote = { id: string; supplier: string; amount_cents: number; chosen: boolean };
export type Payment = { id: string; item_id: string; label: string; amount_cents: number; due_on: string | null; paid_on: string | null; paid_by: string | null; transaction_id: string | null; merchant: string | null; account_label: string | null };
export type Item = {
  id: string;
  category: string;
  title: string;
  due_on: string | null;
  amount_cents: number | null;
  estimated: boolean;
  unit_label: string | null;
  unit_cents: number | null;
  unit_count: number | null;
  address: string | null;
  address_note: string | null;
  note: string | null;
  responsible_id: string | null;
  done_at: string | null;
  done_by: string | null;
  payments: Payment[];
  quotes: Quote[];
};
export type Stop = {
  id: string;
  day: string;
  at_time: string | null;
  title: string;
  category: string | null;
  duration_min: number | null;
  address: string | null;
  cost_cents: number | null;
  estimated: boolean;
  reservation: string | null;
  tip: string | null;
  note: string | null;
  done_at: string | null;
  done_by: string | null;
  position: number;
};
export type PlanLink = { id: string; item_id: string | null; stop_id: string | null; url: string; title: string; note: string | null };
export type PlanFile = { id: string; item_id: string | null; stop_id: string | null; kind: "photo" | "attachment"; name: string; mime: string; size_bytes: number };
export type Guest = { id: string; name: string; people: number; status: "pending" | "yes" | "no" };
export type Planning = {
  id: string;
  space: "meu" | "nosso";
  kind: PlanningKind;
  name: string;
  place: string | null;
  note: string | null;
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  budget_cents: number | null;
  goal_id: string | null;
  shopping_list_id: string | null;
  status: "active" | "done";
  days: { day: string; title: string | null; note: string | null }[];
  stops: Stop[];
  items: Item[];
  links: PlanLink[];
  files: PlanFile[];
  guests: Guest[];
};
/** Who takes part: both in Nosso (the blue person first), only the owner in Meu. */
export type Crew = { userId: string; person: Pick<Person, "name" | "initial" | "color"> }[];
export type Opened = { planning: Planning; crew: Crew; me: string; today: string };
export type PlanData = Opened & { goal: { id: string; name: string; savedCents: number } | null; list: { id: string; name: string; toBuy: number } | null };
export type Debit = { id: string; merchant: string; date: string; cents: number };

/** Every screen inside a planning reads the planning itself: once it is here, they open at once. */
export function PlanScreen({ children, keyboard, gap }: { children: (d: PlanData) => React.ReactNode; keyboard?: boolean; gap?: number }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen<PlanData> path={`plans/${id}`} keyboard={keyboard} gap={gap} fallbackBack="/plans">{children}</Screen>;
}

/** Checklist groups in the order they first appear. */
export function groupItems<T extends { category: string }>(items: T[]): { category: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups].map(([category, list]) => ({ category, items: list }));
}

export const crewOptions = (crew: Crew) => crew.map((c) => ({ value: c.userId, label: c.person.name }));

export const cardBox = { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 18 } as const;

export const KIND_TINT: Record<PlanningKind, { bg: string; fg: string }> = {
  trip: { bg: "#e6ecf6", fg: "#2b4579" },
  event: { bg: colors.warningBg, fg: colors.warningFg },
  party: { bg: "#f3eef8", fg: "#4e3f73" },
};

export function KindIcon({ kind, size = 12, color = KIND_TINT[kind].fg }: { kind: PlanningKind; size?: number; color?: string }) {
  const Icon = kind === "trip" ? PlaneIcon : kind === "party" ? PartyIcon : CalendarIcon;
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}

/** Tinted tag of a planning: "Viagem · Nosso", "Checklist · Reservas". */
export function KindTag({ kind, text, icon = <KindIcon kind={kind} />, center }: { kind: PlanningKind; text?: string; icon?: React.ReactNode; center?: boolean }) {
  return (
    <Row gap={6} style={{ alignSelf: center ? "center" : "flex-start", flexShrink: 1, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: KIND_TINT[kind].bg }}>
      {icon}
      <Txt size={11} weight="medium" lh={15} color={KIND_TINT[kind].fg} numberOfLines={1} style={{ flexShrink: 1 }}>{text ?? KIND_ONE[kind]}</Txt>
    </Row>
  );
}

export const EmptyBox = ({ children }: { children: React.ReactNode }) => (
  <View style={{ borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.dashed, paddingHorizontal: 16, paddingVertical: 12 }}>
    <Txt size={14} color={colors.mutedForeground}>{children}</Txt>
  </View>
);

/** Avatar of the responsible, or both of them when nobody in particular is. Nothing in Meu. */
export function Responsible({ crew, id, size = 24 }: { crew: Crew; id: string | null; size?: number }) {
  if (crew.length < 2) return null;
  const one = crew.find((c) => c.userId === id);
  return one ? <Avatar person={one.person} size={size} /> : <CoupleAvatars people={crew.map((c) => c.person)} size={size} />;
}

/** "≈" in front of anything that is still an estimate. */
export function Cost({ cents, estimated, size = 14 }: { cents: number | null; estimated?: boolean; size?: number }) {
  return <Txt size={size} weight="medium" tabular color={cents === null ? colors.mutedForeground : colors.foreground}>{cents === null ? "—" : `${estimated ? "≈ " : ""}${formatBRL(cents)}`}</Txt>;
}

/** The look of a checkbox: 24px box in a 44px target. */
export function CheckTarget({ done, label, onPress, style }: { done: boolean; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label} onPress={onPress} style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }, style]}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: done ? colors.primary : "#c9ccc6", backgroundColor: done ? colors.primary : colors.card, alignItems: "center", justifyContent: "center" }}>
        {done ? <CheckIcon size={16} color="#ffffff" strokeWidth={2.4} /> : null}
      </View>
    </Pressable>
  );
}

/** Done or not, already counting the tap that is still being saved. */
export function useDone(of: "item" | "stop", id: string, saved: boolean) {
  const taps = useTaps(of === "item" ? "togglePlanItem" : "toggleStop");
  const tapped = taps.tapped("done");
  const done = tapped === undefined ? saved : tapped === "1";
  return { done, toggle: () => taps.tap("done", done ? "0" : "1", { id, done: done ? "0" : "1" }) };
}

export const doneText = { textDecorationLine: "line-through" } as const;

/** "sex 12" tile of a day. */
export function DayTile({ date, active, size = 44, outlined }: { date: string; active?: boolean; size?: number; outlined?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: active ? colors.primary : outlined ? colors.card : colors.subtle, borderWidth: outlined && !active ? 1 : 0, borderColor: colors.border }}>
      <Txt size={11} lh={13} color={active ? colors.onPrimaryMuted : colors.mutedForeground}>{weekday(date)}</Txt>
      <Txt size={16} lh={19} weight="medium" tabular color={active ? "#ffffff" : colors.foreground}>{Number(date.slice(8, 10))}</Txt>
    </View>
  );
}

export function AddressBox({ address, note }: { address: string; note?: string | null }) {
  return (
    <Press onPress={() => openUrl(mapSearchUrl(address))} label={`Abrir ${address} no mapa`} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.md, backgroundColor: colors.subtle, paddingHorizontal: 12, paddingVertical: 8 }}>
      <PinIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} />
      <View style={{ flex: 1 }}>
        <Txt size={13}>{address}</Txt>
        {note ? <Txt size={12} color={colors.mutedForeground}>{note}</Txt> : null}
      </View>
      <Txt size={12} weight="medium" color={colors.primary}>Mapa ↗</Txt>
    </Press>
  );
}

/** Coloured strip inside the budget card: the goal, or the list that goes with it. */
export function Strip({ href, tone, children }: { href: string; tone: "goal" | "list"; children: string }) {
  const [bg, fg] = tone === "goal" ? [colors.secondary, colors.secondaryForeground] : ["#f3eef8", "#3b2f5a"];
  return (
    <Press href={href} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.md, backgroundColor: bg, paddingHorizontal: 12, paddingVertical: 8 }}>
      <Txt size={13} color={fg} style={{ flex: 1 }}>{children}</Txt>
      <ChevronRightIcon size={16} color={fg} />
    </Press>
  );
}

// ---------- Photos ----------

/** Address and credentials of a private file: only who can open the planning gets it. */
export function usePrivateFile() {
  const { session, space } = useSession();
  return (id: string) => ({ uri: `${config.apiUrl}/api/mobile/file/${id}`, headers: { Authorization: `Bearer ${session?.access_token ?? ""}`, "x-prumo-space": space } });
}

export function Photo({ file, style, onPress }: { file: Pick<PlanFile, "id" | "name">; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const source = usePrivateFile();
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={file.name} onPress={onPress ?? (() => setOpen(true))} style={[{ overflow: "hidden", backgroundColor: colors.muted }, style]}>
        <Image source={source(file.id)} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
      </Pressable>
      {open ? (
        <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
          <View style={{ flex: 1, backgroundColor: "#0b0d0b" }}>
            <Image source={source(file.id)} resizeMode="contain" accessibilityLabel={file.name} style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={() => setOpen(false)} style={{ position: "absolute", top: insets.top + 12, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center" }}>
              <XIcon size={20} />
            </Pressable>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/** The photo of the planning itself, latest first; undefined keeps the drawing of its kind. */
export const coverPhoto = (planning: Planning) => planning.files.filter((f) => f.kind === "photo" && !f.item_id && !f.stop_id).at(-1);

/** Cover of a planning: the latest photo of its album, or a drawing of its kind. */
export function Cover({ planning, tall }: { planning: Planning; tall?: boolean }) {
  const source = usePrivateFile();
  const photo = coverPhoto(planning);
  return (
    <View style={{ height: tall ? 180 : 120, overflow: "hidden", backgroundColor: colors.muted }}>
      {photo ? <Image source={source(photo.id)} resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : planning.kind === "trip" ? <BeachCover tall={tall} /> : planning.kind === "party" ? <PartyCover /> : <EventCover />}
    </View>
  );
}

const slice = { width: "100%", height: "100%", preserveAspectRatio: "xMidYMid slice" } as const;

function BeachCover({ tall }: { tall?: boolean }) {
  const y = tall
    ? { h: 180, sun: 58, a: "M0 104 C 80 94, 170 115, 350 99 V 180 H 0 Z", b: "M0 126 C 90 115, 200 137, 350 122 V 180 H 0 Z", c: "M0 151 C 120 140, 230 162, 350 148 V 180 H 0 Z", trunk: "M64 155 C 70 108, 78 81, 92 58", top: 58 }
    : { h: 120, sun: 38, a: "M0 70 C 80 62, 170 77, 350 66 V 120 H 0 Z", b: "M0 84 C 90 77, 200 91, 350 82 V 120 H 0 Z", c: "M0 101 C 120 94, 230 108, 350 98 V 120 H 0 Z", trunk: "M64 103 C 70 72, 78 54, 92 38", top: 38 };
  const leaf = `M92 ${y.top}`;
  return (
    <Svg {...slice} viewBox={`0 0 350 ${y.h}`}>
      <Rect width={350} height={y.h} fill="#D9E7EF" />
      <Circle cx={270} cy={y.sun} r={26} fill="#F2D488" />
      <Path d={y.a} fill="#7FAFC4" />
      <Path d={y.b} fill="#4F8AA6" />
      <Path d={y.c} fill="#E9D7B5" />
      <Path d={y.trunk} stroke="#6B4F33" strokeWidth={5} fill="none" strokeLinecap="round" />
      <Path d={`${leaf} c -20 -8 -38 2 -46 14 ${leaf} c 18 -12 38 -8 48 4 ${leaf} c -6 -18 4 -30 16 -36 ${leaf} c -22 2 -30 16 -32 28`} stroke="#2F6A4F" strokeWidth={6} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

const FLAGS = ["#1D4D3F", "#B4582A", "#3A5BA0", "#F2D488"];

function PartyCover() {
  return (
    <Svg {...slice} viewBox="0 0 350 120">
      <Rect width={350} height={120} fill="#F3EEF8" />
      <Path d="M0 26 Q 175 46 350 26" stroke="#4A4E48" strokeWidth={1.5} fill="none" />
      {Array.from({ length: 9 }, (_, i) => <Path key={i} d={`M${20 + 36 * i} 30 l14 26 l14 -26 Z`} fill={FLAGS[i % FLAGS.length]} />)}
      <Rect x={120} y={86} width={110} height={46} rx={6} fill="#ffffff" stroke="#C9CCC6" />
      <Rect x={140} y={66} width={70} height={22} rx={4} fill="#ffffff" stroke="#C9CCC6" />
      <Path d="M175 52v14" stroke="#B4582A" strokeWidth={3} strokeLinecap="round" />
      <Circle cx={175} cy={48} r={4} fill="#F2D488" />
    </Svg>
  );
}

function EventCover() {
  return (
    <Svg {...slice} viewBox="0 0 350 120">
      <Rect width={350} height={120} fill="#F5EDD8" />
      {[60, 130, 205, 285].map((x, i) => (
        <G key={x}>
          <Path d={`M${x} 0 v${i % 2 ? 30 : 46}`} stroke="#8A6100" strokeWidth={1.5} />
          <Circle cx={x} cy={i % 2 ? 38 : 54} r={8} fill="#F2D488" />
        </G>
      ))}
      <Path d="M0 98 C 90 88, 240 106, 350 94 V 120 H 0 Z" fill="#E3D3A8" />
      <Circle cx={166} cy={82} r={15} stroke="#8A6100" strokeWidth={4} fill="none" />
      <Circle cx={186} cy={82} r={15} stroke="#B4582A" strokeWidth={4} fill="none" />
    </Svg>
  );
}

/** Not a real map: the stops of the day in order, over drawn streets. The row under it opens the real one. */
export function RouteSketch({ stops }: { stops: number }) {
  const count = Math.min(stops, 8);
  const points = Array.from({ length: count }, (_, i) => ({ x: count === 1 ? 175 : Math.round(34 + (282 * i) / (count - 1)), y: [34, 62, 44, 76, 30, 58, 40, 70][i] }));
  return (
    <View style={{ height: 120 }}>
      <Svg {...slice} viewBox="0 0 350 120">
        <Rect width={350} height={120} fill="#EEF0EA" />
        <Path d="M0 92 C 60 86, 110 100, 180 88 S 300 70, 350 78 V 120 H 0 Z" fill="#CFE0EA" />
        <Path d="M30 0 L 60 120 M120 0 L 140 120 M210 0 L 220 120 M0 40 H350 M0 70 H350" stroke="#ffffff" strokeWidth={5} fill="none" />
        {count > 1 ? <Polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} stroke="#1D4D3F" strokeWidth={2.5} strokeDasharray={[5, 5]} fill="none" /> : null}
        {points.map((p, i) => (
          <G key={i}>
            <Circle cx={p.x} cy={p.y} r={9} fill="#1D4D3F" stroke="#ffffff" strokeWidth={2} />
            <SvgText x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize={10} fontWeight="600" fill="#ffffff">{String(i + 1)}</SvgText>
          </G>
        ))}
      </Svg>
    </View>
  );
}

export const openItem = (planningId: string, itemId: string) => go(`/plans/${planningId}/items/${itemId}`);
