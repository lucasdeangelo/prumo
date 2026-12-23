import { View } from "react-native";

import { installed, useAppUpdate } from "@/lib/update";

import { DownloadIcon } from "./icons";
import { Button, Row, Txt } from "./kit";
import { colors, radius } from "./theme";

/** "Nova versão do Prumo": shown on Início while a newer APK is on the server. */
export function UpdateBanner() {
  const { release, show, download, dismiss } = useAppUpdate();
  if (!show || !release) return null;
  return (
    <View accessibilityRole="summary" style={{ gap: 12, borderRadius: radius.lg, backgroundColor: colors.secondary, padding: 16 }}>
      <Row gap={10} align="flex-start">
        <DownloadIcon size={20} color={colors.secondaryForeground} strokeWidth={1.8} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={15} weight="semibold" color={colors.secondaryForeground}>Nova versão do Prumo: {release.version}</Txt>
          {release.notes.length ? <Txt size={13} color={colors.secondaryForeground}>{release.notes.join(" · ")}</Txt> : null}
        </View>
      </Row>
      <Row gap={8}>
        <Button style={{ flex: 1 }} size="sm" onPress={download}>Atualizar</Button>
        <Button style={{ flex: 1 }} size="sm" variant="ghost" color={colors.secondaryForeground} onPress={dismiss}>Agora não</Button>
      </Row>
      <Txt size={12} color={colors.secondaryForeground}>Baixe o arquivo e toque nele para instalar por cima. Seus dados continuam.</Txt>
    </View>
  );
}

/** Footer line in Ajustes: installed version, and the update when there is one. */
export function AppVersion() {
  const { release, download } = useAppUpdate();
  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <Txt size={13} color={colors.mutedForeground}>Prumo {installed.version}</Txt>
      {release ? <Button full={false} size="sm" variant="outline" onPress={download}>{`Atualizar para ${release.version}`}</Button> : null}
    </View>
  );
}
