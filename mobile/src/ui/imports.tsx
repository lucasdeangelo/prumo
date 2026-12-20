import { View } from "react-native";

import { Label, PageHeader, Row, Txt } from "./kit";
import { colors, fonts, radius } from "./theme";

/** Header of the import flow: back arrow and "Etapa N de 3" on the right. */
export function StepHeader({ back, step }: { back?: string; step?: 1 | 2 | 3 }) {
  return <PageHeader back={back} action={step ? <Label>{`Etapa ${step} de 3`}</Label> : undefined} />;
}

export function Steps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <Row gap={6}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={{ flex: 1, height: 4, borderRadius: radius.full, backgroundColor: n <= step ? colors.primary : colors.border }} />
      ))}
    </Row>
  );
}

export function FormatTag({ children }: { children: string }) {
  return (
    <View style={{ backgroundColor: colors.subtle, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: "flex-start" }}>
      <Txt size={11} style={{ fontFamily: fonts.mono }} color="#4a4e48">{children}</Txt>
    </View>
  );
}

/** A "label · value" line of a summary card. */
export function Line({ label, children, strong, first }: { label: string; children: React.ReactNode; strong?: boolean; first?: boolean }) {
  return (
    <Row style={{ justifyContent: "space-between", paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}>
      <Txt size={14} weight={strong ? "medium" : "regular"} color={strong ? colors.foreground : colors.mutedForeground}>{label}</Txt>
      {typeof children === "string" ? <Txt size={14} tabular weight={strong ? "medium" : "regular"}>{children}</Txt> : children}
    </Row>
  );
}

/** Small bordered label ("Importação manual", "Só totais"). */
export function Tagline({ children }: { children: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: colors.card }}>
      <Txt size={11} weight="medium" color="#4a4e48">{children}</Txt>
    </View>
  );
}

export function InfoNote({ children, tone = "blue" }: { children: string; tone?: "blue" | "plain" | "green" | "warn" }) {
  const palette = {
    blue: { bg: "#e6ecf6", fg: "#233a63", border: "transparent" },
    plain: { bg: colors.card, fg: colors.mutedForeground, border: colors.border },
    green: { bg: colors.secondary, fg: colors.secondaryForeground, border: "transparent" },
    warn: { bg: colors.warningBg, fg: colors.warningFg, border: "transparent" },
  }[tone];
  return (
    <View style={{ backgroundColor: palette.bg, borderColor: palette.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14 }}>
      <Txt size={13} lh={19} color={palette.fg}>{children}</Txt>
    </View>
  );
}
