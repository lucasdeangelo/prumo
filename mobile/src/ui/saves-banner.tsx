import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { saves, useSaves } from "@/lib/query";

import { Press, Txt } from "./kit";
import { colors, radius } from "./theme";

/** Taps that could not be saved after a few tries: nothing is lost until the person says so. */
export function SavesBanner() {
  const { stuck, pending } = useSaves();
  const insets = useSafeAreaInsets();
  if (!stuck) return null;
  return (
    <View accessibilityRole="alert" style={{ position: "absolute", top: insets.top + 12, left: 20, right: 20, zIndex: 10, gap: 8, borderRadius: radius.lg, backgroundColor: colors.foreground, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Txt size={14} color={colors.background}>Não deu para falar com o servidor. {pending === 1 ? "1 alteração ainda não foi salva" : `${pending} alterações ainda não foram salvas`}.</Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Press onPress={() => saves.retry()} style={{ flex: 1, minHeight: 44, borderRadius: radius.full, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" }}>
          <Txt size={14} weight="semibold">Tentar agora</Txt>
        </Press>
        <Press onPress={() => saves.discard()} style={{ minHeight: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" }}>
          <Txt size={14} weight="medium" color={colors.background}>Descartar</Txt>
        </Press>
      </View>
    </View>
  );
}
