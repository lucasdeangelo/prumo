import { centsToInput } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useAction } from "@/lib/query";
import { Button, Card, FormMessage, PageHeader, Press, Stack, Txt } from "@/ui/kit";
import { LinkFields } from "@/ui/purchase-forms";
import { openUrl, type LinkView } from "@/ui/purchases";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Data = { planId: string; planName: string; link: LinkView };

export default function EditLink() {
  const { id, linkId } = useLocalSearchParams<{ id: string; linkId: string }>();
  return (
    <Screen<Data> path={`purchases/${id}/links/${linkId}`} keyboard gap={16} fallbackBack={`/purchases/${id}`}>
      {(d) => <EditLinkView key={d.link.id} d={d} />}
    </Screen>
  );
}

function EditLinkView({ d }: { d: Data }) {
  const update = useAction("updateLink");
  const remove = useAction("removeLink");
  const [f, setF] = useState({ title: d.link.title, price: d.link.priceCents ? centsToInput(d.link.priceCents) : "", priceNote: d.link.priceNote ?? "", details: d.link.details ?? "" });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  return (
    <>
      <PageHeader title={d.link.store} subtitle={d.planName} back={`/purchases/${d.planId}`} />
      <Press onPress={() => openUrl(d.link.url)} label="Abrir link"><Txt size={14} color={colors.primary} numberOfLines={1}>{d.link.url}</Txt></Press>
      <Card>
        <Stack>
          <LinkFields f={f} set={set} />
          <FormMessage state={update.state} />
          <Button pending={update.pending} onPress={() => update.run({ id: d.link.id, ...f })}>Salvar</Button>
        </Stack>
      </Card>
      <Button variant="ghost" color={colors.danger} pending={remove.pending} pendingText="Removendo…" onPress={() => remove.run({ id: d.link.id })}>Remover link</Button>
    </>
  );
}
