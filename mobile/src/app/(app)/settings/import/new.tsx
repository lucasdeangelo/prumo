import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { useAction } from "@/lib/query";
import { UploadIcon } from "@/ui/icons";
import { FormatTag, StepHeader, Steps } from "@/ui/imports";
import { FormMessage, Row, Stack, Txt } from "@/ui/kit";
import { Page } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["application/x-ofx", "application/ofx", "text/csv", "text/comma-separated-values", "text/plain", "application/pdf", "application/vnd.ms-excel", "application/octet-stream", "*/*"];

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Base64 without depending on btoa/Buffer, in chunks so a 10 MB file does not build huge strings at once. */
function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += 3 * 4096) {
    const end = Math.min(start + 3 * 4096, bytes.length);
    let out = "";
    for (let i = start; i < end; i += 3) {
      const a = bytes[i];
      const b = i + 1 < end ? bytes[i + 1] : 0;
      const c = i + 2 < end ? bytes[i + 2] : 0;
      out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | (b >> 4)] + (i + 1 < end ? ALPHABET[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < end ? ALPHABET[c & 63] : "=");
    }
    parts.push(out);
  }
  return parts.join("");
}

export default function NewImport() {
  const { account } = useLocalSearchParams<{ account?: string }>();
  const upload = useAction("uploadStatement");
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick() {
    setError(null);
    const picked = await getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    if (asset.size && asset.size > MAX_BYTES) return setError("O arquivo passa de 10 MB.");
    setReading(asset.name);
    try {
      const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
      if (bytes.length > MAX_BYTES) return setError("O arquivo passa de 10 MB.");
      await upload.run({ fileName: asset.name, content: toBase64(bytes), account: account ?? "" });
    } catch {
      setError("Não conseguimos ler esse arquivo. Tente de novo.");
    } finally {
      setReading(null);
    }
  }

  const busy = Boolean(reading) || upload.pending;
  return (
    <Page gap={16}>
      <StepHeader back="/settings/import" step={1} />
      <Steps step={1} />
      <Stack gap={6}>
        <Txt size={24} weight="medium" tracking={-0.48}>Mande o extrato</Txt>
        <Txt size={13} lh={19} color={colors.mutedForeground}>O Prumo reconhece o banco, a conta e o período pelo arquivo.</Txt>
      </Stack>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={pick}
        style={({ pressed }) => ({ borderWidth: 1.5, borderStyle: "dashed", borderColor: pressed ? colors.primary : "#b9c9c0", borderRadius: radius.lg, backgroundColor: colors.card, paddingVertical: 22, paddingHorizontal: 16, alignItems: "center", gap: 8 })}
      >
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center" }}>
          <UploadIcon size={22} color={colors.primary} />
        </View>
        <Txt size={13} weight="medium">{busy ? `Lendo ${reading ?? "o arquivo"}…` : "Escolher arquivo"}</Txt>
        <Row gap={4}>
          <FormatTag>OFX</FormatTag>
          <FormatTag>CSV</FormatTag>
          <FormatTag>PDF</FormatTag>
          <Txt size={12} color={colors.mutedForeground}>até 10 MB</Txt>
        </Row>
      </Pressable>
      <FormMessage state={error ? { error } : upload.state} />
      <Txt size={12} color={colors.mutedForeground} center>No app do banco, exporte o extrato e salve o arquivo no celular (ou baixe do e-mail). Depois escolha aqui.</Txt>
    </Page>
  );
}
