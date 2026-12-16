// Compras: pieces shared by the purchase screens (same drawing as components/app on the web).
import { formatDayShort } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { storeInitials } from "@domain/purchases";
import { Linking, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

import { PlusIcon } from "./icons";
import { Flex, Press, Row, Txt } from "./kit";
import { colors, radius } from "./theme";

export type LinkView = {
  id: string;
  planId: string;
  url: string;
  store: string;
  title: string;
  imageUrl: string | null;
  priceCents: number | null;
  priceNote: string | null;
  details: string | null;
  checkFailed: boolean;
};

export function openUrl(url: string) {
  // Only web pages: links come from what people pasted.
  if (/^https?:\/\//i.test(url)) Linking.openURL(url).catch(() => {});
}

export function Progress({ value, total, color = colors.primary }: { value: number; total: number; color?: string }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((value / total) * 100))) : 0;
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} accessibilityLabel={`${pct}% guardado`} style={{ height: 6, borderRadius: 3, backgroundColor: colors.muted, overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

/** Dashed row that starts something ("Geladeira, fogão, viagem…  +"). */
export function DashedAdd({ text, href, onPress }: { text: string; href?: string; onPress?: () => void }) {
  return (
    <Press href={href} onPress={onPress} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.dashed, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Flex><Txt size={14} color={colors.mutedForeground}>{text}</Txt></Flex>
      <PlusIcon size={16} color={colors.mutedForeground} />
    </Press>
  );
}

export function DashedNote({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.dashed, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Txt size={14} color={colors.mutedForeground}>{children}</Txt>
    </View>
  );
}

export function StoreMark({ store }: { store: string }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center" }}>
      <Txt size={13} weight="semibold">{storeInitials(store)}</Txt>
    </View>
  );
}

export function Badge({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.secondary, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Txt size={11} weight="medium" color={colors.secondaryForeground} lh={16}>{children}</Txt>
    </View>
  );
}

/** One saved link: store, price, "Editar" and "Abrir ↗". */
export function LinkRow({ link, cheapestId, ceiling, asModel }: { link: LinkView; cheapestId: string | null; ceiling?: number | null; asModel?: boolean }) {
  const over = ceiling && link.priceCents && link.priceCents > ceiling;
  const caption = [asModel ? link.details ?? link.store : link.priceNote, asModel ? link.store : null, over ? "acima do teto" : null, link.checkFailed ? "preço não conferido" : null].filter(Boolean).join(" · ");
  return (
    <Row style={{ paddingHorizontal: 16, paddingVertical: 12 }} align="center">
      <StoreMark store={link.store} />
      <Flex style={{ gap: 2 }}>
        <Row gap={8}>
          <Txt size={15} weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{asModel ? link.title : link.store}</Txt>
          {link.id === cheapestId ? <Badge>{asModel ? "Mais barato" : "Menor preço"}</Badge> : null}
        </Row>
        {caption ? <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{caption}</Txt> : null}
      </Flex>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <Txt size={15} weight="medium" tabular>{link.priceCents ? formatBRL(link.priceCents) : "—"}</Txt>
        <Row gap={14}>
          <Press href={`/purchases/${link.planId}/links/${link.id}`} style={{ minHeight: 32, justifyContent: "center" }}><Txt size={13} weight="medium" color={colors.primary}>Editar</Txt></Press>
          <Press onPress={() => openUrl(link.url)} style={{ minHeight: 32, justifyContent: "center" }} label={`Abrir ${link.store}`}><Txt size={13} weight="medium" color={colors.primary}>Abrir ↗</Txt></Press>
        </Row>
      </View>
    </Row>
  );
}

/** One series (the lowest price of the day), thin line, the lowest point marked. */
export function PriceLine({ series, width }: { series: { date: string; cents: number }[]; width: number }) {
  const w = Math.max(200, width);
  const h = 96;
  const pad = 8;
  const values = series.map((p) => p.cents);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const first = t(series[0].date);
  const span = Math.max(1, t(series[series.length - 1].date) - first);
  const x = (d: string) => pad + ((t(d) - first) / span) * (w - pad * 2);
  const y = (v: number) => (max === min ? h / 2 : pad + (1 - (v - min) / (max - min)) * (h - pad * 2));
  const path = series.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.cents).toFixed(1)}`).join(" ");
  const low = series.find((p) => p.cents === min)!;
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`Menor preço do dia entre ${formatDayShort(series[0].date)} e ${formatDayShort(series[series.length - 1].date)}: de ${formatBRL(max)} a ${formatBRL(min)}`}>
      <Svg width={w} height={h}>
        <Line x1={pad} x2={w - pad} y1={y(min)} y2={y(min)} stroke={colors.border} strokeDasharray="3 3" />
        <Path d={path} fill="none" stroke={colors.primary} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={x(low.date)} cy={y(min)} r={4} fill={colors.primary} stroke={colors.card} strokeWidth={2} />
      </Svg>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt size={12} color={colors.mutedForeground}>{formatDayShort(series[0].date)}</Txt>
        <Txt size={12} color={colors.mutedForeground}>{formatDayShort(series[series.length - 1].date)}</Txt>
      </Row>
    </View>
  );
}
