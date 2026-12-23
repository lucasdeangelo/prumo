import { centsToInput, formatBRL } from "@domain/money";
import type { PlanKind } from "@domain/purchases";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";

import { useAction } from "@/lib/query";
import { Button, Card, FormMessage, Input, Muted, PageHeader, RadioCard, Stack, Txt } from "@/ui/kit";
import { LinkFields } from "@/ui/purchase-forms";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Target = { id: string; name: string; mode: "product" | "type"; kind: PlanKind; links: number; cheapestCents: number | null; space: "meu" | "nosso" | null };
type Preview = { url: string; title: string | null; imageUrl: string | null; priceCents: number | null; store: string; fetched: boolean };
type Data =
  | { stage: "ask"; plano: string | null; error: string | null }
  | { stage: "error"; plano: string | null; error: string }
  | { stage: "preview"; plano: string | null; preview: Preview; targets: Target[] };

export default function SaveLink() {
  const { url, plano, erro } = useLocalSearchParams<{ url?: string; plano?: string; erro?: string }>();
  const query = new URLSearchParams({ ...(url ? { url } : {}), ...(plano ? { plano } : {}), ...(erro ? { erro } : {}) }).toString();
  return (
    <Screen<Data> path={`purchases/link${query ? `?${query}` : ""}`} keyboard gap={16}>
      {(d) => (
        <>
          <PageHeader title="Salvar link" back={d.plano ? `/purchases/${d.plano}` : "/purchases"} />
          {d.stage === "preview" ? <SaveForm key={d.preview.url} d={d} /> : <Ask plano={d.plano} error={d.error} />}
        </>
      )}
    </Screen>
  );
}

function Ask({ plano, error }: { plano: string | null; error: string | null }) {
  const [url, setUrl] = useState("");
  const paste = useAction("pasteLink");
  return (
    <Stack gap={12}>
      <Input value={url} onChangeText={setUrl} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} autoFocus accessibilityLabel="Link do produto" />
      {error ? <FormMessage state={{ error }} /> : null}
      <Button pending={paste.pending} pendingText="Lendo a página…" disabled={!url.trim()} onPress={() => paste.run({ url, plano })}>Ler o link</Button>
    </Stack>
  );
}

function SaveForm({ d }: { d: Extract<Data, { stage: "preview" }> }) {
  const { preview, targets } = d;
  const { run, pending, state } = useAction("saveLink");
  const [target, setTarget] = useState(targets[0]?.id ?? "new");
  const [f, setF] = useState({ title: preview.title ?? "", price: preview.priceCents ? centsToInput(preview.priceCents) : "", priceNote: "", details: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  const options = [
    ...targets.filter((t) => t.mode === "product").map((t) => ({ t, label: "Mesmo produto", hint: `Vira o ${t.links + 1}º link do mesmo produto.${t.cheapestCents ? ` Hoje o menor preço é ${formatBRL(t.cheapestCents)}.` : ""}` })),
    ...targets.filter((t) => t.mode === "type").map((t) => ({ t, label: "Como opção de um tipo de produto", hint: `Compara com ${t.links} ${t.links === 1 ? "modelo" : "modelos"} salvos.` })),
  ];
  return (
    <>
      <Card style={{ gap: 8 }}>
        {preview.imageUrl ? <Image source={{ uri: preview.imageUrl }} accessibilityIgnoresInvertColors style={{ height: 176, borderRadius: radius.md }} resizeMode="contain" /> : null}
        <Txt size={13} color={colors.mutedForeground}>{preview.store}</Txt>
        <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{preview.url}</Txt>
      </Card>
      <Muted size={13}>{preview.fetched ? "Lemos a página e trouxemos o que ela diz do produto. Confira antes de salvar." : `A ${preview.store} não deixou ler a página agora. Escreva o nome e o preço.`}</Muted>
      <Stack gap={20}>
        <LinkFields f={f} set={set} />
        <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Onde salvar">
          <Txt size={14} weight="medium">Onde salvar</Txt>
          {options.map(({ t, label, hint }) => (
            <RadioCard key={t.id} selected={target === t.id} onPress={() => setTarget(t.id)} title={`${t.name}${t.space ? ` · ${t.space === "nosso" ? "Nosso" : "Meu"}` : ""}`} body={`${label} · ${hint}`} />
          ))}
          <RadioCard selected={target === "new"} onPress={() => setTarget("new")} title="Novo plano de compra" body="Escolha se é fixa, semanal, imprevisto ou grande" />
        </View>
        <Muted size={13}>O Prumo confere o preço deste link uma vez por dia e avisa quando ele cair.</Muted>
        <FormMessage state={state} />
        <Button pending={pending} onPress={() => run({ ...f, url: preview.url, store: preview.store, image: preview.imageUrl ?? "", planId: target })}>
          {target === "new" ? "Continuar" : `Salvar no plano ${targets.find((t) => t.id === target)?.name ?? ""}`}
        </Button>
      </Stack>
    </>
  );
}
