import { useSyncExternalStore } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Press, Txt } from "./kit";
import { colors, fabShadow, radius } from "./theme";

type Bar = { message: string; finish: () => void } | null;

let bar: Bar = null;
const listeners = new Set<() => void>();

/** While a list is being arranged (ui/arrange.tsx), the layout shows this bar in the place of the "+" button. */
export function setArrangeBar(next: Bar) {
  bar = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useArrangeBar = () => useSyncExternalStore(subscribe, () => bar);

export function ArrangeBar({ message, finish }: NonNullable<Bar>) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: "absolute", left: 20, right: 20, bottom: 88 + insets.bottom, minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 28, backgroundColor: colors.foreground, paddingLeft: 20, paddingRight: 6, paddingVertical: 6, ...fabShadow }}>
      <Txt size={13} color={colors.background} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{message}</Txt>
      <Press onPress={finish} style={{ minHeight: 44, borderRadius: radius.full, backgroundColor: colors.background, paddingHorizontal: 20, justifyContent: "center" }}>
        <Txt size={14} weight="semibold">Concluir</Txt>
      </Press>
    </View>
  );
}
